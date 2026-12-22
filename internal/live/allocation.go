package live

import (
	"database/sql"
	"encoding/json"
	"errors"
	"regexp"
	"slices"
	"strings"
)

const allocationSchema = `
CREATE TABLE model_pool(id INTEGER PRIMARY KEY CHECK(id=1),models TEXT NOT NULL,cursor INTEGER NOT NULL);
INSERT INTO model_pool VALUES(1,'[]',0);
CREATE TABLE allocations(execution TEXT PRIMARY KEY,session TEXT NOT NULL,model TEXT NOT NULL,reason TEXT NOT NULL,response TEXT NOT NULL DEFAULT '');
`

type Allocation struct{ Session, Model, Reason, Response, State string }
type Pool struct {
	Models []string
	Loads  map[string]int
	Recent []Allocation
	Cursor int
}

var modelID = regexp.MustCompile(`^[a-zA-Z0-9_][a-zA-Z0-9.:/_-]{0,127}$`)

func (s *Service) SetPool(models []string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return unavailable
	}
	clean := []string{}
	for _, v := range models {
		v = strings.TrimSpace(v)
		if v == "" || slices.Contains(clean, v) {
			continue
		}
		if !modelID.MatchString(v) || v == "auto" {
			return errors.New("请使用本机可用的模型标识，每行一个")
		}
		clean = append(clean, v)
	}
	_, e := s.db.Exec("UPDATE model_pool SET models=?,cursor=0 WHERE id=1", string(encode(clean)))
	return e
}
func inUse(a *session) bool {
	return a != nil && a.ExecutionID != "" && !a.waiting() && a.State != "review" && a.State != "offline"
}
func (s *Service) pool() (Pool, error) {
	p := Pool{Loads: map[string]int{}, Recent: []Allocation{}}
	var raw []byte
	if s.db.QueryRow("SELECT models,cursor FROM model_pool WHERE id=1").Scan(&raw, &p.Cursor) != nil || json.Unmarshal(raw, &p.Models) != nil {
		return p, unavailable
	}
	for _, a := range s.sessions {
		if inUse(a) {
			p.Loads[a.Model]++
		}
	}
	return p, nil
}
func (s *Service) ModelPool() (Pool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return Pool{}, unavailable
	}
	p, e := s.pool()
	if e != nil {
		return p, e
	}
	rows, e := s.db.Query("SELECT session,model,reason,response,state FROM allocations a JOIN executions e ON e.execution_id=a.execution ORDER BY a.rowid DESC LIMIT 100")
	if e != nil {
		return p, e
	}
	defer rows.Close()
	for rows.Next() {
		var r Allocation
		if e = rows.Scan(&r.Session, &r.Model, &r.Reason, &r.Response, &r.State); e != nil {
			return p, e
		}
		p.Recent = append(p.Recent, r)
	}
	return p, rows.Err()
}
func (s *Service) allocate(a *session, request string, available ...string) error {
	p, e := s.pool()
	if e != nil {
		return e
	}
	pref, e := s.preferences()
	if e != nil {
		return e
	}
	profile := pref.Products["codex"]
	for m := range profile.Extra {
		available = append(available, m)
	}
	p.Models = slices.DeleteFunc(p.Models, func(m string) bool { return slices.Contains(profile.Disabled, m) })
	a.assignment = "本机默认"
	if request != "" && request != "auto" {
		if !slices.Contains(p.Models, request) && (!slices.Contains(available, request) || slices.Contains(profile.Disabled, request)) {
			return errors.New("模型目录已更新，请重新选择")
		}
		a.Model = request
		a.assignment = "固定"
		return nil
	}
	if len(p.Models) == 0 || pref.ModelMode == "fixed" {
		if slices.Contains(available, profile.Default) && !slices.Contains(profile.Disabled, profile.Default) {
			a.Model = profile.Default
			a.assignment = "产品默认"
		}
		return nil
	}
	best := p.Cursor % len(p.Models)
	for i := 1; i < len(p.Models); i++ {
		k := (i + p.Cursor) % len(p.Models)
		if p.Loads[p.Models[k]] < p.Loads[p.Models[best]] {
			best = k
		}
	}
	a.Model = p.Models[best]
	a.assignment = "低负载轮询"
	a.nextCursor = best + 1
	return nil
}
func (a *session) recordAllocation(tx *sql.Tx) error {
	if a.assignment != "" {
		if a.nextCursor > 0 {
			if _, e := tx.Exec("UPDATE model_pool SET cursor=?", a.nextCursor); e != nil {
				return e
			}
		}
		if _, e := tx.Exec("INSERT INTO allocations(execution,session,model,reason) VALUES(?,?,?,?)", a.ExecutionID, a.ID, a.Model, a.assignment); e != nil {
			return e
		}
		a.assignment = ""
		a.nextCursor = 0
	}
	for id, state := range a.states {
		if state == "running" || state == "starting" {
			if _, e := tx.Exec("INSERT INTO allocations(execution,session,model,reason) VALUES(?,?,?,?) ON CONFLICT(execution) DO UPDATE SET model=excluded.model", id, a.ID, a.Model, "沿用会话"); e != nil {
				return e
			}
		}
	}
	if a.limited != "" {
		if _, e := tx.Exec("UPDATE allocations SET response=? WHERE execution=?", a.limitNote, a.limited); e != nil {
			return e
		}
		a.LimitReason = a.limitNote
		a.limited = ""
	}
	return nil
}
func (s *Service) BotLimit(id string, limit int) (ProjectBot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return ProjectBot{}, unavailable
	}
	b, e := s.bot(id)
	if e != nil || limit < 1 || limit > 8 {
		return ProjectBot{}, stale
	}
	active, e := s.batchesLocked()
	if e != nil {
		return b, e
	}
	for _, v := range active {
		if v.BotID == id {
			return b, errors.New("批次活动期间不能调整名额")
		}
	}
	b.Limit = limit
	b.Revision++
	_, e = s.db.Exec("UPDATE project_bots SET revision=?,data=? WHERE id=?", b.Revision, string(encode(b)), id)
	return b, e
}
