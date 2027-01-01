package live

import (
	"database/sql"
	"encoding/json"
	"slices"
	"time"
)

// The immutable revisions retain every prior attempt. A retry gets a new
// binding, even if it uses the same model, project and installed program.
func (b Batch) attempt(t Task) string {
	if t.Mandate != nil {
		return digest(encode([]any{t.Mandate.ID, t.ScopeRevision, t.ExecutionID, t.SessionID}))
	}
	return digest(encode([]any{b.BotID, b.ProjectID, b.ID, b.Version, b.Authorization, t.ID, t.ScopeRevision, t.Agent, t.Program, t.Mode, t.ExecutionID, t.SessionID}))
}
func (a *session) bindWorker(tx *sql.Tx, b *Batch) error {
	for i := range b.Tasks {
		t := &b.Tasks[i]
		if t.ID != a.TaskID {
			continue
		}
		agent, path := b.executor(*t)
		if !b.permits(*t) || b.Authorization == "" || b.ProjectID != a.ProjectID || a.Planner || b.PlannerID == a.ID || t.SessionID != a.ID || a.ExecutionID == "" || t.ExecutionID != a.ExecutionID || agent != a.Installation.Agent || path != a.Program {
			return stale
		}
		t.Agent, t.Program = agent, path
		t.Attempt = b.attempt(*t)
		if h := t.Handoff; h != nil {
			if h.Stage == "queued" {
				h.Stage = "transferred"
			} else if h.Stage == "restoring" {
				h.Stage = "restored"
			}
		}
		if t.Mandate != nil {
			t.Context = &TaskContext{MandateID: t.Mandate.ID, Attempt: t.Attempt, ExecutionID: t.ExecutionID, SessionID: t.SessionID, Agent: t.Agent, Model: a.Model, Thread: a.Thread, Workspace: a.Workspace, Baseline: t.Mandate.Baseline}
			if t.Lease != nil {
				t.Context.Baseline = t.Lease.Baseline
			}
		}
		r, e := tx.Exec("UPDATE executions SET task_id=? WHERE execution_id=? AND session_id=? AND project_id=?", a.TaskID, a.ExecutionID, a.ID, a.ProjectID)
		if e != nil {
			return e
		}
		if n, _ := r.RowsAffected(); n != 1 {
			return stale
		}
		return nil
	}
	return stale
}
func (a *session) verifiedResult(tx *sql.Tx, b Batch, t Task, outcome string) (string, bool, error) {
	var raw []byte
	var id string
	e := tx.QueryRow(`SELECT r.result_id,r.data FROM execution_results r JOIN executions e ON e.execution_id=r.execution_id
 WHERE e.execution_id=? AND e.project_id=? AND e.session_id=? AND e.task_id=? AND e.state=?`, t.ExecutionID, b.ProjectID, t.SessionID, t.ID, outcome).Scan(&id, &raw)
	if e == sql.ErrNoRows {
		return "", false, nil
	}
	if e != nil {
		return "", false, e
	}
	var r ExecutionResult
	if !b.permits(t) || json.Unmarshal(raw, &r) != nil || r.ExecutionID != t.ExecutionID || r.SessionID != a.ID || r.ResultID != id || r.ProjectID != b.ProjectID || r.Outcome != outcome || r.Thread != a.Thread || t.Agent != a.Installation.Agent || t.Program != a.Program || t.Attempt != b.attempt(t) {
		return "", false, nil
	}
	switch outcome {
	case "completed":
		// Check the exact final reply that finishTask will assess.
		for j := len(a.Items) - 1; j >= 0; j-- {
			m := a.Items[j]
			if m.ExecutionID == t.ExecutionID && m.Role == "assistant" && m.State == "complete" {
				return id, m.Text != "" && slices.Contains(r.Messages, m.ID), nil
			}
		}
		return "", false, nil
	case "verified", "scoped":
		if r.Path == "" || r.Base == "" || r.Target == "" || r.Exit == nil || len(a.Changes) == 0 || outcome == "verified" && (r.Check != "passed" || *r.Exit != 0) || outcome == "scoped" && r.Check != "scoped" {
			return "", false, nil
		}
	}
	return id, true, nil
}

// Recheck only intents that never acquired a session. Recovery is owned by
// the running service. After a restart the persisted batch is paused.
func (s *Service) watchWorker(batch, task, agent string) {
	time.AfterFunc(15*time.Second, func() {
		s.mu.Lock()
		if s.closed || s.broken {
			s.mu.Unlock()
			return
		}
		b, e := batchFrom(s.db, batch)
		s.mu.Unlock()
		if e != nil || b.State != "running" {
			return
		}
		for _, t := range b.Tasks {
			if t.ID == task && t.Agent == agent && t.State == "unavailable" && t.SessionID == "" {
				if _, e = s.ControlBatch(BatchAction{BatchID: batch, TaskID: task, Revision: b.Revision, Action: "recheck"}); e != nil {
					s.watchWorker(batch, task, agent)
				}
				return
			}
		}
	})
}
func (s *Service) taskChoice(c BatchAction) (Batch, error) {
	s.mu.Lock()
	if s.closed || s.broken {
		s.mu.Unlock()
		return Batch{}, unavailable
	}
	b, e := batchFrom(s.db, c.BatchID)
	s.mu.Unlock()
	if e != nil || b.Revision != c.Revision || b.Authorization == "" || b.State != "running" {
		return Batch{}, stale
	}
	for i := range b.Tasks {
		t := &b.Tasks[i]
		if t.ID == c.TaskID && t.Handoff != nil && c.Action != "recheck" && c.Action != "cancel" {
			return Batch{}, stale
		}
		if t.ID != c.TaskID || t.SessionID != "" || t.ExecutionID != "" || t.State != "unavailable" && t.State != "ready" {
			continue
		}
		if c.Action == "cancel" {
			t.State = "cancelled"
		} else {
			if t.Mode != "read" {
				return Batch{}, stale
			}
			agent := t.Agent
			if c.Action == "replace" {
				agent = c.Text
			}
			if !channelFor(agent).bot.worker {
				return Batch{}, stale
			}
			pinned := ""
			if c.Action == "recheck" {
				pinned = t.Program
			}
			installations, e := s.ScanAgent(agent, pinned, true)
			if e != nil || len(installations) == 0 || !installations[0].Usable() {
				return Batch{}, stale
			}
			pref, e := s.Preferences()
			if e != nil || pref.Products[productID(agent)].Disconnected {
				return Batch{}, stale
			}
			t.Agent, t.Program, t.State = agent, installations[0].Path, "ready"
			if c.Action != "recheck" {
				t.Routing = &TaskRouting{Agent: agent, Program: t.Program}
			}
			b.grantTask(t, []string{t.ID}, c.Action, uid())
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.closed || s.broken {
			return Batch{}, unavailable
		}
		if _, e = s.botProject(b.ProjectID); e != nil {
			return Batch{}, e
		}
		b.Notice = ""
		if c.Action == "cancel" && len(b.Tasks) == 1 {
			b.State = "cancelled"
		}
		if e = s.saveBatch(&b); e != nil {
			return Batch{}, e
		}
		s.wake()
		return b, nil
	}
	return Batch{}, stale
}
func (s *Service) taskProjection(rows []Batch) {
	active, position := 0, 0
	for i := len(rows) - 1; i >= 0; i-- {
		b := &rows[i]
		for k := range b.Tasks {
			t := &b.Tasks[k]
			for j := range t.Follows {
				note := &t.Follows[j]
				if a := s.sessions[note.SessionID]; a != nil && a.TaskID == t.ID && a.BatchID == b.ID {
					if n, ok := a.index[note.ID]; ok {
						item := a.Items[n]
						if item.ID == note.ID && item.ExecutionID != "" {
							note.State = "pendingDelivery"
							if item.State == "accepted" || item.State == "recorded" || item.State == "complete" && item.Native != "" {
								note.State = "delivered"
							}
						}
					}
				}
			}
			if t.State == "running" {
				active++
				if a := s.sessions[t.SessionID]; a != nil && a.ExecutionID == t.ExecutionID {
					t.CanTransfer = b.Contract == 1 && b.State == "running" && t.Attempt != "" && !t.transferring() && t.Readback == "" && t.Continuation == "" && !a.waiting() && len(a.Queue) == 0 && a.State == "running" && a.Turn != "" && (external(t.Agent) && a.checkCancel != nil || !external(t.Agent) && a.Installation.Features.Interrupt)
					if t.Context != nil {
						t.Context.Model = a.Model
					}
					t.Stage = map[string]string{"connecting": "正在连接", "starting": "正在发送", "running": "执行中", "waiting_model": "已入队"}[a.State]
					if a.State == "starting" && a.link != nil && a.link.submitted != "" {
						if idx, ok := a.index[a.link.submitted]; ok && a.Items[idx].ExecutionID == t.ExecutionID {
							t.Stage = "指令已发送"
						}
					}
					if a.waiting() {
						t.Stage = "等待确认"
					}
					for _, m := range a.Items {
						if m.ExecutionID == t.ExecutionID && m.Role == "assistant" && m.State == "complete" {
							t.State = "checking"
							break
						}
					}
				}
			}
			if b.State == "running" && b.eligible(*t) {
				position++
				t.Stage = "已入队"
				t.QueuePosition = position
			}
		}
	}
	for i := range rows {
		rows[i].Active = active
	}
}
