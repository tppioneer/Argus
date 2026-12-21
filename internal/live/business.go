package live

import (
	"encoding/json"
	"strings"
)

func (b *Batch) requestRule(t *Task) {
	if strings.TrimSpace(t.Question) == "" {
		return
	}
	d := Decision{ID: uid(), SessionID: b.ID, ExecutionID: t.ID, Revision: 1, State: "pending", Kind: "business", Blocking: true}
	d.Scope = digest(encode([]any{b.ProjectID, b.BotID, b.Version, t.ID, t.Question, t.Sources, d.ID}))
	q := Question{ID: "rule", Header: t.Title, Question: t.Question, IsOther: true}
	for _, v := range t.Options {
		if strings.TrimSpace(v) != "" {
			q.Options = append(q.Options, Option{Label: v, Description: "仅适用于 " + t.Title})
		}
	}
	d.Questions = []Question{q}
	t.Rule = &d
	t.State = "decision"
}

type BusinessRequest struct {
	Title, Directory string
	Decisions        []Decision
}

func (s *Service) BotDecisions() ([]BusinessRequest, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	rows, err := s.db.Query("SELECT data FROM bot_batches WHERE json_extract(data,'$.State') IN ('approved','running','paused') ORDER BY rowid")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []BusinessRequest{}
	for rows.Next() {
		var b Batch
		var raw []byte
		if rows.Scan(&raw) != nil || json.Unmarshal(raw, &b) != nil {
			return nil, unavailable
		}
		for _, t := range b.Tasks {
			if t.Rule == nil || t.Rule.State != "pending" {
				continue
			}
			for _, p := range s.projects {
				if p.ID == b.ProjectID {
					out = append(out, BusinessRequest{Title: t.Title, Directory: p.Directory, Decisions: []Decision{*t.Rule}})
					break
				}
			}
		}
	}
	return out, rows.Err()
}
func (s *Service) resolveRule(r Resolution, c Command) (string, error) {
	b, e := batchFrom(s.db, r.Session)
	if e != nil {
		return "", stale
	}
	for i := range b.Tasks {
		t := &b.Tasks[i]
		d := t.Rule
		if d == nil || t.State != "decision" || t.ID != r.ExecutionID || d.ID != r.RequestID || d.Revision != r.Revision || d.Scope != r.Scope || d.State != "pending" {
			continue
		}
		v := strings.TrimSpace(r.Answers["rule"])
		if v == "" || len(v) > 6000 {
			return "", stale
		}
		d.Answers = map[string]string{"rule": v}
		d.State = "delivered"
		d.Revision++
		t.State = "ready"
		tx, e := s.db.Begin()
		if e != nil {
			return "", unavailable
		}
		defer tx.Rollback()
		if _, e = tx.Exec("INSERT INTO live_operations VALUES(?,?,?)", c.ID, b.ID, digest(encode(c))); e != nil {
			return "", unavailable
		}
		if e = b.save(tx); e != nil {
			return "", e
		}
		if tx.Commit() != nil {
			return "", unavailable
		}
		s.wake()
		return b.ID, nil
	}
	return "", stale
}
