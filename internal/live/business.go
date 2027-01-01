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
	BotID, Topic, TopicTitle string
	Title, Directory         string
	Decisions                []Decision
}

func (s *Service) BotDecisions() ([]BusinessRequest, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	rows, err := s.db.Query("SELECT b.data,coalesce(c.id,''),coalesce(c.title,'') FROM bot_batches b LEFT JOIN bot_links l ON l.batch=b.id LEFT JOIN bot_conversations c ON l.conversation=c.id WHERE json_extract(b.data,'$.State') IN ('review','approved','running','paused') ORDER BY b.rowid")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []BusinessRequest{}
	for rows.Next() {
		var b Batch
		var raw []byte
		var topic, title string
		if rows.Scan(&raw, &topic, &title) != nil || json.Unmarshal(raw, &b) != nil {
			return nil, unavailable
		}
		if b.ReadScope != nil {
			for _, p := range s.projects {
				if p.ID == b.ProjectID {
					out = append(out, BusinessRequest{BotID: b.BotID, Topic: topic, TopicTitle: title, Title: p.Name, Directory: p.Directory, Decisions: []Decision{*b.ReadScope}})
				}
			}
		}
		for _, t := range b.Tasks {
			if id, question := b.taskDecision(t); id != "" {
				for _, p := range s.projects {
					if p.ID == b.ProjectID {
						decision := Decision{ID: id, Kind: "botExecution", SessionID: b.ID, ExecutionID: t.ID, Revision: b.Revision, State: "pending", Blocking: true, Questions: []Question{{ID: "execution", Question: question, Header: t.Title}}}
						out = append(out, BusinessRequest{BotID: b.BotID, Topic: topic, TopicTitle: title, Title: t.Title, Directory: p.Directory, Decisions: []Decision{decision}})
						break
					}
				}
			}
			if t.Rule == nil || t.Rule.State != "pending" {
				continue
			}
			for _, p := range s.projects {
				if p.ID == b.ProjectID {
					out = append(out, BusinessRequest{BotID: b.BotID, Topic: topic, TopicTitle: title, Title: t.Title, Directory: p.Directory, Decisions: []Decision{*t.Rule}})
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
	if b.ReadScope != nil && r.RequestID == b.ReadScope.ID {
		if _, err := s.botProject(b.ProjectID); err != nil {
			return "", err
		}
		if err := b.allowReads(r); err != nil {
			return "", err
		}
		return s.recordAnswer(b, c)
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
		return s.recordAnswer(b, c)
	}
	return "", stale
}
func (s *Service) recordAnswer(b Batch, c Command) (string, error) {
	tx, e := s.db.Begin()
	if e != nil {
		return "", unavailable
	}
	defer tx.Rollback()
	if _, e = tx.Exec("INSERT INTO live_operations VALUES(?,?,?)", c.ID, b.ID, digest(encode(c))); e != nil {
		return "", unavailable
	}
	for _, t := range b.Tasks {
		if t.Rule != nil && t.Rule.ID == c.Target && t.Ticket != nil {
			if err := recordDecisionRoute(tx, c, b.BotID, t.Ticket.ID); err != nil {
				return "", err
			}
		}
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

// One unanswered request covers only the remaining read-only tasks.
func (b *Batch) groupReads() error {
	if b.Mode != "read" || b.State != "approved" || b.ReadScope != nil {
		return stale
	}
	for i := range b.Tasks {
		if b.Tasks[i].State == "ready" && b.Tasks[i].Mode == "read" {
			b.Tasks[i].State = "scope"
		}
	}
	b.regroup()
	if b.ReadScope == nil {
		return stale
	}
	b.State = "running"
	return nil
}
func (b *Batch) regroup() {
	b.ReadScope = nil
	q := Question{ID: "project", Header: b.ProjectID, Question: "确认本项目只读分析范围"}
	for _, t := range b.Tasks {
		if t.State == "scope" {
			q.Options = append(q.Options, Option{Label: t.Title, Description: t.ID})
		}
	}
	if len(q.Options) == 0 {
		return
	}
	d := Decision{ID: uid(), Kind: "project", SessionID: b.ID, ExecutionID: b.ID, Revision: 1, State: "pending", Blocking: true, Questions: []Question{q}}
	d.Scope = digest(encode([]any{b.ID, b.ProjectID, d.ID, q}))
	b.ReadScope = &d
}
func (b *Batch) allowReads(r Resolution) error {
	d := b.ReadScope
	if d == nil || r.RequestID != d.ID || r.Revision != d.Revision || r.Scope != d.Scope || r.ExecutionID != b.ID {
		return stale
	}
	count := 0
	for i := range b.Tasks {
		t := &b.Tasks[i]
		if t.State == "scope" && t.Mode == "read" && r.Answers[t.ID] == "read" {
			t.State = "ready"
			count++
		}
	}
	if count == 0 || count != len(r.Answers) {
		return stale
	}
	b.Notice = "已授权所选项只读分析，执行结果见任务详情"
	b.regroup()
	return nil
}

func (b Batch) taskDecision(t Task) (string, string) {
	if t.Once != nil && b.State == "review" {
		return "once-" + t.Once.IntentRef, "核对本次执行者 · " + t.Title
	}
	if t.Handoff != nil && t.Handoff.Stage == "review" && t.State == "interrupted" {
		return t.Handoff.ID, "确认移交或恢复原执行者 · " + t.Title
	}
	return "", ""
}
