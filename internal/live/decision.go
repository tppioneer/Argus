package live

import (
	"database/sql"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"time"
)

const decisionSchema = `
CREATE TABLE decisions(request_id TEXT PRIMARY KEY, execution_id TEXT NOT NULL, session_id TEXT NOT NULL, kind TEXT NOT NULL, revision INTEGER NOT NULL, scope_digest TEXT NOT NULL, state TEXT NOT NULL, data TEXT NOT NULL);
CREATE INDEX decisions_by_execution ON decisions(execution_id,state);
`

type Option struct{ Label, Description string }
type ApprovalCommand struct{ Command, Cwd, Reason, Extra string }
type Question struct {
	Execution            *ApprovalCommand `json:",omitempty"`
	ID, Header, Question string
	IsOther, IsSecret    bool
	Options              []Option
}
type Decision struct {
	Access                                               *SessionAccess `json:",omitempty"`
	Origin                                               string         `json:",omitempty"`
	WaitingSince                                         int64          `json:",omitempty"`
	Permission                                           bool
	ID, Kind, SessionID, ExecutionID, Scope, Turn, State string
	Revision                                             int
	Blocking                                             bool
	Questions                                            []Question
	Answers                                              map[string]string
}
type Resolution struct {
	ID, Session, ExecutionID, RequestID, Scope string
	Revision                                   int
	Answers                                    map[string]string
}

func (a *session) ask(f frame) (action, bool, string) {
	var r struct {
		ThreadID, TurnID, ItemID string
		Questions                []Question
		IsBlocking               *bool
	}
	if !a.Installation.Features.Questions || json.Unmarshal(f.Params, &r) != nil || a.State != "running" || a.ExecutionID == "" || a.Thread != r.ThreadID || a.Turn != r.TurnID || len(r.Questions) == 0 || r.ItemID == "" {
		return action{}, true, "无法核对本次提问的来源，未发送答复"
	}
	ids := map[string]bool{}
	for _, q := range r.Questions {
		if q.IsSecret || q.ID == "" || ids[q.ID] || q.Question == "" {
			return action{}, true, "当前问题不支持在此作答，请勿发送敏感凭据"
		}
		ids[q.ID] = true
	}
	if a.requests == nil {
		a.requests = map[string]string{}
	}
	raw := string(f.ID)
	if _, exists := a.requests[raw]; exists {
		return action{}, false, ""
	}
	d := Decision{ID: uid(), Kind: "question", SessionID: a.ID, ExecutionID: a.ExecutionID, Turn: a.Turn, Revision: 1, State: "pending", Blocking: r.IsBlocking == nil || *r.IsBlocking, Questions: r.Questions}
	d.Scope = digest(encode([]any{a.ProjectID, a.ID, a.ExecutionID, a.Thread, a.Turn, d.ID, r}))
	a.requests[raw] = d.ID
	a.Decisions = append(a.Decisions, d)
	return action{}, true, ""
}

func (a *session) decision(id string) *Decision {
	for i := range a.Decisions {
		if a.Decisions[i].ID == id {
			return &a.Decisions[i]
		}
	}
	return nil
}
func (a *session) waiting() bool {
	return slices.ContainsFunc(a.Decisions, func(d Decision) bool { return d.Blocking && (d.State == "pending" || d.State == "submitted") })
}

func (a *session) resolved(f frame) (action, bool, string) {
	var r struct {
		ThreadID  string
		RequestID json.RawMessage
	}
	if json.Unmarshal(f.Params, &r) != nil || r.ThreadID != a.Thread {
		return action{}, false, ""
	}
	key := string(r.RequestID)
	d := a.decision(a.requests[key])
	if d == nil {
		return action{}, false, ""
	}
	delete(a.approvals, d.ID)
	delete(a.requests, key)
	if d.State == "submitted" {
		d.State = "delivered"
		a.observation.Receipt = d.ID
	} else {
		d.State = "expired"
	}
	d.Revision++
	return action{}, true, ""
}
func (a *session) expireRequests() {
	a.approvals = nil
	for key, id := range a.requests {
		if d := a.decision(id); d != nil {
			if d.State == "submitted" {
				d.State = "unverified"
			} else {
				d.State = "expired"
			}
			d.Revision++
		}
		delete(a.requests, key)
	}
}
func (a *session) persistDecisions(tx *sql.Tx) error {
	for i := range a.Decisions {
		d := &a.Decisions[i]
		if d.Blocking && d.State == "pending" && d.WaitingSince == 0 {
			d.WaitingSince = time.Now().UnixMilli()
		}
		result, err := tx.Exec(`INSERT INTO decisions VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(request_id) DO UPDATE SET state=excluded.state,revision=excluded.revision,data=excluded.data WHERE decisions.revision < excluded.revision`, d.ID, d.ExecutionID, d.SessionID, d.Kind, d.Revision, d.Scope, d.State, string(encode(d)))
		if err != nil {
			return err
		}
		n, err := result.RowsAffected()
		if err != nil {
			return err
		}
		if n == 0 {
			continue
		}
		kind := "DecisionResolved"
		if d.State == "pending" {
			kind = "DecisionRequested"
		}
		if err = emitReceipt(tx, kind, d.ID, d.Revision, d.ExecutionID, d.State); err != nil {
			return err
		}
	}
	return nil
}

// ResolveDecision consumes the local request before writing to its original pipe.
// The native JSON-RPC id never passes through the renderer.
func (s *Service) ResolveDecision(r Resolution) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.resolveDecision(r)
}
func (s *Service) resolveDecision(r Resolution) (string, error) {
	if s.broken || s.closed {
		return "", unavailable
	}
	if len(r.ID) < 8 || len(r.ID) > 100 || len(encode(r.Answers)) > 64000 {
		return "", stale
	}
	cmd := Command{ID: r.ID, Action: "answer", Session: r.Session, Target: r.RequestID, Text: digest(encode(r))}
	var session, hash string
	err := s.db.QueryRow("SELECT session,digest FROM live_operations WHERE id=?", r.ID).Scan(&session, &hash)
	if err == nil {
		if hash != digest(encode(cmd)) {
			return "", stale
		}
		return session, nil
	}
	if err != sql.ErrNoRows {
		return "", unavailable
	}
	a := s.sessions[r.Session]
	if a == nil {
		return s.resolveRule(r, cmd)
	}
	d := a.decision(r.RequestID)
	if d == nil || d.State != "pending" || d.Scope != r.Scope || d.Revision != r.Revision || d.ExecutionID != r.ExecutionID || a.ExecutionID != r.ExecutionID {
		return "", stale
	}
	if d.Kind != "question" {
		return s.resolveChange(a, d, r, cmd)
	}
	if (a.link == nil && a.pendingAnswer == nil) || a.Turn != d.Turn || a.State != "running" {
		return "", stale
	}
	var native string
	for raw, id := range a.requests {
		if id == d.ID {
			native = raw
			break
		}
	}
	if native == "" || len(r.Answers) != len(d.Questions) {
		return "", stale
	}
	answers := object{}
	dAnswers := map[string]string{}
	for _, q := range d.Questions {
		value := strings.TrimSpace(r.Answers[q.ID])
		if value == "" || len(q.Options) > 0 && !q.IsOther && !slices.ContainsFunc(q.Options, func(o Option) bool { return o.Label == value }) {
			return "", errors.New("请完成当前问题后确认")
		}
		answers[q.ID] = object{"answers": []string{value}}
		dAnswers[q.ID] = value
	}
	reply := object{"answers": answers}
	if d.Permission && a.pendingAnswer == nil {
		reply = a.approvals[d.ID][dAnswers["permission"]]
		if reply == nil {
			return "", stale
		}
	}
	d.Answers = dAnswers
	d.State = "submitted"
	d.Revision++
	a.put(Item{ID: d.ID, ExecutionID: a.ExecutionID, Role: "answer", State: "recorded", Turn: a.Turn})
	if err = s.commit(a, &cmd); err != nil {
		return "", err
	}
	if a.pendingAnswer != nil && a.pendingAnswer.key == native {
		a.pendingAnswer.answers <- dAnswers
	} else {
		a.post(action{"@reply", native, reply})
	}
	return a.ID, nil
}
