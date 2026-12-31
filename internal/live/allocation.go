package live

import (
	"argus.local/desktop/internal/agent"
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
type ProductLoad struct {
	Cursor int
	Loads  map[string]int
}
type Pool struct {
	Products map[string]ProductLoad
	Models   []string
	Loads    map[string]int
	Recent   []Allocation
	Cursor   int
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
	if e == nil {
		s.releaseFirstTurns()
	}
	return e
}
func inUse(a *session) bool {
	return a != nil && a.ExecutionID != "" && !a.waiting() && a.State != "review" && a.State != "waiting_model" && a.State != "offline"
}
func (s *Service) pool() (Pool, error) {
	p := Pool{Loads: map[string]int{}, Recent: []Allocation{}}
	var raw []byte
	if s.db.QueryRow("SELECT models,cursor FROM model_pool WHERE id=1").Scan(&raw, &p.Cursor) != nil || json.Unmarshal(raw, &p.Models) != nil {
		return p, unavailable
	}
	pref, e := s.preferences()
	if e != nil {
		return p, e
	}
	p.Products = map[string]ProductLoad{"codex": {p.Cursor, p.Loads}}
	for _, product := range directory().products {
		id := product.id
		if id == "codex" {
			continue
		}
		p.Products[id] = ProductLoad{pref.Cursors[id], map[string]int{}}
	}
	for _, a := range s.sessions {
		if inUse(a) {
			if loads := p.Products[productID(a.Installation.Agent)].Loads; loads != nil {
				loads[a.Model]++
			}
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
func productID(id string) string {
	if id == "" {
		return "codex"
	}
	if owner := directory().owners[id]; owner != "" {
		return owner
	}
	return id
}

// A legacy OpenCode selection and a legacy Codex pool retain their scope until
// the owner explicitly chooses participants in the product's pool.
func candidates(info agent.Installation, pref AgentPreferences, legacy []string) (enabled, rotation []string) {
	id := productID(info.Agent)
	profile := pref.Products[id]
	all := slices.Clone(info.Models)
	if info.DefaultModel != "" && !slices.Contains(all, info.DefaultModel) {
		all = append(all, info.DefaultModel)
	}
	manual := make([]string, 0, len(profile.Extra))
	for m := range profile.Extra {
		manual = append(manual, m)
	}
	slices.Sort(manual)
	all = append(all, manual...)
	participants := profile.Pool
	if id == "codex" {
		all = append(all, legacy...)
		if participants == nil && len(legacy) > 0 {
			participants = legacy
		}
	} else if id == "opencode" && pref.OpenModel != "" {
		all = append(all, pref.OpenModel)
		if participants == nil && profile.Default == "" && len(profile.Extra) == 0 {
			participants = []string{pref.OpenModel}
		}
	}
	for _, m := range all {
		if m != "" && !slices.Contains(profile.Disabled, m) && !slices.Contains(enabled, m) {
			enabled = append(enabled, m)
		}
	}
	if participants == nil {
		return enabled, enabled
	}
	for _, m := range participants {
		if slices.Contains(enabled, m) && !slices.Contains(rotation, m) {
			rotation = append(rotation, m)
		}
	}
	return enabled, rotation
}
func (s *Service) allocate(a *session, request string, info agent.Installation, batch bool) error {
	p, e := s.pool()
	if e != nil {
		return e
	}
	pref, e := s.preferences()
	if e != nil {
		return e
	}
	id := productID(info.Agent)
	profile := pref.Products[id]
	if profile.Disconnected {
		return errors.New("请先在设置中接入所选 Agent")
	}
	active, rotation := candidates(info, pref, p.Models)
	if request != "" && request != "auto" && request != "default" {
		if !slices.Contains(active, request) {
			return errors.New("模型目录已更新，请重新选择")
		}
		a.Model = request
		a.assignment = "固定"
		return nil
	}
	if len(rotation) == 0 && request == "auto" && !batch {
		return errors.New("当前产品没有参与轮询的模型，请在设置中选择")
	}
	// A Bot uses the same product settings as a new conversation. A fixed
	// preference takes precedence even while another session uses that model.
	if batch && request == "" && pref.ModelMode == "fixed" && profile.Default != "" && !slices.Contains(active, profile.Default) {
		return errors.New("请在设置中核对该 Agent 的固定模型")
	}
	if len(rotation) == 0 || request == "default" || (request == "" && pref.ModelMode == "fixed") {
		a.assignment = "本机默认"
		defaults := []string{profile.Default, info.DefaultModel}
		if id == "opencode" {
			defaults = append(defaults, pref.OpenModel)
		}
		if batch && profile.Default != "" && slices.Contains(active, profile.Default) {
			a.assignment = "固定"
		}
		for _, m := range append(defaults, active...) {
			if slices.Contains(active, m) {
				a.Model = m
				return nil
			}
		}
		if id != "codex" || len(info.Models) > 0 {
			return errors.New("请在设置中启用可用模型")
		}
		return nil
	}
	a.rotate(rotation, p.Products[id], !batch && request == "auto")
	return nil
}
func (a *session) rotate(rotation []string, load ProductLoad, wait bool) {
	best := load.Cursor % len(rotation)
	for i := 1; i < len(rotation); i++ {
		k := (load.Cursor + i) % len(rotation)
		if load.Loads[rotation[k]] < load.Loads[rotation[best]] {
			best = k
		}
	}
	a.Automatic = true
	if wait && load.Loads[rotation[best]] > 0 {
		a.State = "waiting_model"
		return
	}
	// Keep this session out of its own load count until a slot is reserved.
	if a.State == "waiting_model" {
		a.State = "starting"
	}
	a.Model = rotation[best]
	a.assignment = "低负载轮询"
	a.nextCursor = best + 1
}
func (a *session) recordAllocation(tx *sql.Tx) error {
	if a.assignment != "" {
		if a.nextCursor > 0 {
			var e error
			id := a.rotationKey
			if id == "" {
				id = productID(a.Installation.Agent)
			}
			if id == "codex" {
				_, e = tx.Exec("UPDATE model_pool SET cursor=?", a.nextCursor)
			} else {
				_, e = tx.Exec("UPDATE agent_preferences SET data=json_patch(data,json_object('Cursors',json_object(?,?))) WHERE id=1", id, a.nextCursor)
			}
			if e != nil {
				return e
			}
		}
		if _, e := tx.Exec("INSERT INTO allocations(execution,session,model,reason) VALUES(?,?,?,?)", a.ExecutionID, a.ID, a.Model, a.assignment); e != nil {
			return e
		}
		a.assignment = ""
		a.nextCursor = 0
		a.rotationKey = ""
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
			return b, errors.New("当前有活动批次，结束后可调整并发数")
		}
	}
	b.Limit = limit
	b.Revision++
	_, e = s.db.Exec("UPDATE project_bots SET revision=?,data=? WHERE id=?", b.Revision, string(encode(b)), id)
	return b, e
}

// ModelUsage reads the full execution history for one product/model. It does
// not consult the recent activity limit or advance any scheduling cursor.
type ModelConversation struct {
	ID, Title, Project string
	Running            bool
}

func (s *Service) ModelUsage(sessionID string) ([]ModelConversation, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	target := s.sessions[sessionID]
	if target == nil {
		return nil, stale
	}
	out := []ModelConversation{}
	if target.Model == "" || target.State == "waiting_model" {
		return out, nil
	}
	product := productID(target.Installation.Agent)
	rows, err := s.db.Query(`SELECT DISTINCT a.session FROM allocations a JOIN executions e ON e.execution_id=a.execution
 WHERE a.model=? AND (e.state='completed' OR EXISTS (SELECT 1 FROM native_turns t WHERE t.execution_id=a.execution))`, target.Model)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	used := map[string]bool{}
	for rows.Next() {
		var id string
		if err = rows.Scan(&id); err != nil {
			return nil, err
		}
		used[id] = true
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	names := map[string]string{}
	for _, project := range s.projects {
		names[project.ID] = project.Name
	}
	for _, a := range s.sessions {
		if productID(a.Installation.Agent) != product {
			continue
		}
		running := a.Model == target.Model && inUse(a)
		if !running && !used[a.ID] {
			continue
		}
		project := names[a.ProjectID]
		if project == "" {
			project = "未关联项目"
		}
		title := a.Title
		if a.Planner {
			title = "Bot 主控"
		}
		out = append(out, ModelConversation{a.ID, title, project, running})
	}
	slices.SortFunc(out, func(a, b ModelConversation) int {
		if a.Running != b.Running {
			if a.Running {
				return -1
			}
			return 1
		}
		if a.ID == b.ID {
			return 0
		}
		if a.ID == sessionID {
			return -1
		}
		if b.ID == sessionID {
			return 1
		}
		return strings.Compare(a.ID, b.ID)
	})
	return out, nil
}
