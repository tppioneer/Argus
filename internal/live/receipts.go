package live

import (
	"database/sql"
	"encoding/json"
	"os"
	"time"
)

const receiptSchema = `
CREATE TABLE execution_results(execution_id TEXT PRIMARY KEY REFERENCES executions, result_id TEXT NOT NULL UNIQUE, data TEXT NOT NULL);
CREATE TABLE receipt_events(seq INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, aggregate_id TEXT NOT NULL, revision INTEGER NOT NULL, execution_id TEXT NOT NULL REFERENCES executions, state TEXT NOT NULL, occurred_at TEXT NOT NULL, UNIQUE(kind,aggregate_id,revision));
CREATE TABLE consumer_offsets(consumer_id TEXT PRIMARY KEY, ack_seq INTEGER NOT NULL);
CREATE INDEX execution_history ON executions(session_id);
CREATE INDEX receipt_by_execution ON receipt_events(execution_id,seq);
`

type Receipt struct {
	Seq                            int64
	EventID, Kind, AggregateID     string
	Revision                       int
	ExecutionID, State, OccurredAt string
}

func emitReceipt(tx *sql.Tx, kind, aggregate string, rev int, execution, state string) error {
	_, err := tx.Exec("INSERT INTO receipt_events(event_id,kind,aggregate_id,revision,execution_id,state,occurred_at) VALUES(?,?,?,?,?,?,?)", uid(), kind, aggregate, rev, execution, state, time.Now().UTC().Format(time.RFC3339Nano))
	return err
}

// The cursor is host-owned. Projection and offset commit together. The callback
// may only update this local transaction, never send external commands.
func consumeReceipts(db *sql.DB, consumer string, limit int, apply func(*sql.Tx, Receipt) error) error {
	if consumer == "" || limit < 1 || limit > 512 {
		return stale
	}
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	rows, err := tx.Query("SELECT seq,event_id,kind,aggregate_id,revision,execution_id,state,occurred_at FROM receipt_events WHERE seq>COALESCE((SELECT ack_seq FROM consumer_offsets WHERE consumer_id=?),0) ORDER BY seq LIMIT ?", consumer, limit)
	if err != nil {
		return err
	}
	defer rows.Close()
	var page []Receipt
	for rows.Next() {
		var r Receipt
		if err = rows.Scan(&r.Seq, &r.EventID, &r.Kind, &r.AggregateID, &r.Revision, &r.ExecutionID, &r.State, &r.OccurredAt); err != nil {
			return err
		}
		page = append(page, r)
	}
	if err = rows.Err(); err != nil {
		return err
	}
	if len(page) == 0 {
		return nil
	}
	for _, r := range page {
		if err = apply(tx, r); err != nil {
			return err
		}
	}
	_, err = tx.Exec("INSERT INTO consumer_offsets VALUES(?,?) ON CONFLICT(consumer_id) DO UPDATE SET ack_seq=excluded.ack_seq WHERE ack_seq<excluded.ack_seq", consumer, page[len(page)-1].Seq)
	if err != nil {
		return err
	}
	return tx.Commit()
}

// ThreadUsage is the provider's cumulative snapshot, never an estimate of
// billable turn cost. Absence means the adapter supplied no counters.
type ThreadUsage struct{ InputTokens, CachedInputTokens, OutputTokens, TotalTokens *int64 }
type ExecutionResult struct {
	BotRole                                                                                string           `json:",omitempty"`
	ThreadUsage                                                                            *ThreadUsage     `json:",omitempty"`
	ConnectionIssue                                                                        *ConnectionIssue `json:",omitempty"`
	WorkerFacts                                                                            []WorkerFact     `json:",omitempty"`
	ResultID, ExecutionID, SessionID, ProjectID, Agent, Model, Thread, Outcome, FinishedAt string
	Check, Path, Base, Target, Branch, ChangeID                                            string
	Version                                                                                int
	Exit                                                                                   *int
	Turns, Requests, Messages                                                              []string
}

func (a *session) recordState(tx *sql.Tx, id, state string, revision int) error {
	if err := emitReceipt(tx, "ExecutionChanged", id, revision, id, state); err != nil {
		return err
	}
	switch state {
	case "completed", "failed", "interrupted", "removed", "promoted", "rejected", "skipped", "scoped", "verified", "stopped", "not_applied", "unverified", "disconnected":
	default:
		return nil
	}
	r := ExecutionResult{ResultID: uid(), ExecutionID: id, SessionID: a.ID, ProjectID: a.ProjectID, Agent: "Codex", Model: a.Model, Thread: a.Thread, Outcome: state, FinishedAt: time.Now().UTC().Format(time.RFC3339Nano), Check: "not_run"}
	switch {
	case a.TaskID != "":
		r.BotRole = "worker"
	case a.coordinator != nil && a.coordinator.report != nil:
		r.BotRole = "review"
	case a.coordinator != nil && !a.coordinator.analysis:
		r.BotRole = "controller"
	}
	if r.BotRole != "" {
		r.ThreadUsage = a.threadUsage
	}
	if issue := a.ConnectionIssue; issue != nil && issue.Execution == id {
		r.ConnectionIssue = issue
	}
	for _, f := range a.WorkerFacts {
		if f.ExecutionID == id {
			r.WorkerFacts = append(r.WorkerFacts, f)
		}
	}
	if name := map[string]string{"opencode": "OpenCode", "opencode-acp": "OpenCode ACP", "dsh": "DeepSeek Harness", "agy": "Antigravity", "zcode": "ZCode"}[a.Installation.Agent]; name != "" {
		r.Agent = name
	}
	rows, err := tx.Query("SELECT turn_id FROM native_turns WHERE execution_id=? ORDER BY rowid", id)
	if err != nil {
		return err
	}
	defer rows.Close()
	turns := map[string]bool{}
	for rows.Next() {
		var turn string
		if err = rows.Scan(&turn); err != nil {
			return err
		}
		turns[turn] = true
		r.Turns = append(r.Turns, turn)
	}
	if err = rows.Err(); err != nil {
		return err
	}
	for _, it := range a.Items {
		if it.ExecutionID == id || turns[it.Turn] && it.ExecutionID == "" {
			r.Messages = append(r.Messages, it.ID)
		}
	}
	for _, d := range a.Decisions {
		if d.ExecutionID == id {
			r.Requests = append(r.Requests, d.ID)
		}
	}
	for i := len(a.Changes) - 1; i >= 0; i-- {
		x := a.Changes[i]
		if x.ExecutionID != id {
			continue
		}
		r.Path, r.Branch, r.Version, r.Base, r.ChangeID, r.Exit = x.Path, x.Branch, x.Version, x.Base, x.CommandID, x.Exit
		if x.After != "" {
			r.Target = digest([]byte(x.After))
		}
		switch {
		case state == "scoped":
			r.Check = "scoped"
		case state == "verified":
			r.Check = "passed"
		case state == "failed" && x.Exit != nil:
			r.Check = "failed"
		case x.State == "unverified" || state == "stopped":
			r.Check = "unknown"
		}
		break
	}
	if _, err = tx.Exec("INSERT INTO execution_results VALUES(?,?,?)", id, r.ResultID, string(encode(r))); err != nil {
		return err
	}
	return emitReceipt(tx, "ResultRecorded", r.ResultID, 1, id, state)
}

type ExecutionRecord struct {
	ExecutionID, CommandID, State, Reconciliation string
	Revision                                      int
	Result                                        *ExecutionResult
}

// ExecutionHistory reads a projection directly. It never acknowledges an
// orchestrator cursor or reconstructs missing pre-v5 results.
func (s *Service) ExecutionHistory(sessionID string) ([]ExecutionRecord, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken || s.sessions[sessionID] == nil {
		return nil, unavailable
	}
	rows, err := s.db.Query(`SELECT e.execution_id,e.command_id,e.state,e.revision,r.data,
 COALESCE((SELECT state FROM receipt_events WHERE execution_id=e.execution_id AND kind='FileCompared' ORDER BY seq DESC LIMIT 1),'')
 FROM executions e LEFT JOIN execution_results r USING(execution_id) WHERE e.session_id=? ORDER BY e.rowid DESC`, sessionID)
	if err != nil {
		return nil, unavailable
	}
	defer rows.Close()
	out := []ExecutionRecord{}
	for rows.Next() {
		var e ExecutionRecord
		var raw []byte
		if rows.Scan(&e.ExecutionID, &e.CommandID, &e.State, &e.Revision, &raw, &e.Reconciliation) != nil || (raw != nil && json.Unmarshal(raw, &e.Result) != nil) {
			return nil, unavailable
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

// CompareFile records an observation, never changes the original outcome.
func (s *Service) CompareFile(sessionID, executionID string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	a := s.sessions[sessionID]
	if s.closed || s.broken || a == nil {
		return "", unavailable
	}
	for i := len(a.Changes) - 1; i >= 0; i-- {
		x := a.Changes[i]
		if x.ExecutionID != executionID {
			continue
		}
		if x.State != "unverified" || x.After == "" {
			return "", stale
		}
		if _, err := s.bind(a.ProjectID, a.Directory); err != nil || !a.validTree() || branch(a.writeDir()) != x.Branch {
			return "", baselineChanged
		}
		root, err := os.OpenRoot(a.writeDir())
		if err != nil {
			return "", baselineChanged
		}
		defer root.Close()
		actual, _, err := readSource(root, x.Path)
		if err != nil {
			return "", err
		}
		note := "与原文及方案均不同"
		if actual == x.Before {
			note = "与原文一致"
		} else if actual == x.After {
			note = "与方案一致"
		}
		tx, err := s.db.Begin()
		if err != nil {
			return "", unavailable
		}
		defer tx.Rollback()
		var rev int
		if tx.QueryRow("SELECT COALESCE(MAX(revision),0)+1 FROM receipt_events WHERE kind='FileCompared' AND aggregate_id=?", executionID).Scan(&rev) != nil || emitReceipt(tx, "FileCompared", executionID, rev, executionID, note) != nil || tx.Commit() != nil {
			return "", unavailable
		}
		return note, nil
	}
	return "", stale
}
