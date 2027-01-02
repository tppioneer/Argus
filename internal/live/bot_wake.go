package live

import (
	"database/sql"
	"encoding/json"
	"slices"
)

// Conditions, not UI polling, drive the projection. The revision is the
// consumer's per-batch cursor. A changed result set gets a new wake key.
const botWakeSchema = `
CREATE TABLE bot_watches(
 id TEXT PRIMARY KEY,batch TEXT NOT NULL REFERENCES bot_batches(id),
 version INTEGER NOT NULL,scope TEXT NOT NULL,selection TEXT NOT NULL,
 condition TEXT NOT NULL,watermark INTEGER NOT NULL,state TEXT NOT NULL);
CREATE INDEX watches_by_batch ON bot_watches(batch,version);
CREATE TABLE bot_wakes(
 seq INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE,
 batch TEXT NOT NULL REFERENCES bot_batches(id),
 conversation TEXT NOT NULL REFERENCES bot_conversations(id),
 condition TEXT NOT NULL,selection TEXT NOT NULL,
 state TEXT NOT NULL,run TEXT NOT NULL DEFAULT '',summary TEXT NOT NULL DEFAULT '');
CREATE INDEX pending_wakes ON bot_wakes(state,seq);
`

type watch struct {
	BatchID, Condition     string
	PlanRevision, AfterSeq int
	TaskIDs                []string
}

func waitTool() object {
	return tool("wait_for_tasks", "Register a nonblocking subscription for selected task IDs. Use the plan version (not execution revision) and return to the user now. Never poll.", object{
		"batchId": object{"type": "string"}, "planRevision": object{"type": "integer"}, "condition": object{"type": "string", "enum": []string{"results", "decision"}}, "taskIds": object{"type": "array", "items": object{"type": "string"}}, "afterSeq": object{"type": "integer"},
	}, "batchId", "planRevision", "condition", "taskIds")
}
func (m *coordinator) subscribe(raw json.RawMessage) (object, error) {
	var w watch
	if json.Unmarshal(raw, &w) != nil || len(w.TaskIDs) == 0 || w.Condition != "results" && w.Condition != "decision" {
		return nil, stale
	}
	s := m.host
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	tx, e := s.db.Begin()
	if e != nil {
		return nil, e
	}
	defer tx.Rollback()
	b, e := batchFrom(tx, w.BatchID)
	if e != nil || b.ProjectID != m.project || b.BotID != m.bot || b.Authorization == "" || b.Version != w.PlanRevision || w.AfterSeq > b.Revision {
		return nil, stale
	}
	out, e := b.track(tx, w.TaskIDs, w.Condition, true)
	if e != nil {
		return nil, e
	}
	if e = tx.Commit(); e != nil {
		return nil, e
	}
	s.signalBot()
	return out, nil
}
func (b Batch) conditionKey(ids []string, condition string, facts []string) string {
	ids = slices.Clone(ids)
	slices.Sort(ids)
	return digest(encode([]any{b.ID, b.Version, b.Authorization, ids, condition, facts}))
}
func (b Batch) track(tx *sql.Tx, ids []string, condition string, persist bool) (object, error) {
	ids = slices.Clone(ids)
	slices.Sort(ids)
	if len(ids) == 0 || len(slices.Compact(slices.Clone(ids))) != len(ids) {
		return nil, stale
	}
	var facts []string
	found := 0
	for _, t := range b.Tasks {
		if !slices.Contains(ids, t.ID) || t.State == "cancelled" || t.State == "deferred" {
			continue
		}
		found++
		if condition == "decision" {
			if t.Rule != nil && t.Rule.State == "pending" {
				facts = append(facts, t.Rule.ID)
			}
		} else if t.hasReceipt() {
			facts = append(facts, t.ID, t.ExecutionID, t.receiptKey())
		}
	}
	if found != len(ids) {
		return nil, stale
	}
	id := digest(encode([]any{b.ID, b.Version, b.Authorization, ids, condition}))
	state := "waiting"
	if condition == "decision" && len(facts) > 0 || condition == "results" && len(facts) == 3*len(ids) {
		state = "satisfied"
		keys := []string{b.conditionKey(ids, condition, facts)}
		// A decision is tied to the question, independent of later selection changes.
		if b.Contract == 1 && condition == "decision" {
			keys = nil
			for _, ref := range facts {
				keys = append(keys, b.conditionKey(nil, condition, []string{ref}))
			}
		}
		for _, key := range keys {
			if _, e := tx.Exec("INSERT OR IGNORE INTO bot_wakes(id,batch,conversation,condition,selection,state) VALUES(?,?,?,?,?,'pending')", key, b.ID, b.ConversationID, condition, string(encode(ids))); e != nil {
				return nil, e
			}
		}
	}
	// The default watch always follows the current selection. Only explicit
	// subscriptions keep a fixed subset when a new task is appended.
	if !persist {
		return nil, nil
	}
	_, e := tx.Exec(`INSERT INTO bot_watches VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET watermark=excluded.watermark,state=excluded.state`, id, b.ID, b.Version, b.Authorization, string(encode(ids)), condition, b.Revision, state)
	return object{"subscriptionId": id, "status": state, "snapshotSeq": b.Revision}, e
}
func (b Batch) advanceWatches(tx *sql.Tx) error {
	if b.Authorization == "" || b.ConversationID == "" {
		return nil
	}
	all := selectedTasks(b, nil)
	if len(all) == 0 {
		return nil
	}
	// A blocked business decision must not prevent unrelated verified
	// branches from receiving their independent assessment.
	var ready []string
	blocked, decision := true, false
	for _, t := range b.Tasks {
		if t.Rule != nil && t.Rule.State == "pending" {
			decision = true
		}
		if t.hasReceipt() && t.verdict() == "" {
			ready = append(ready, t.ID)
		}
		if b.eligible(t) || t.State == "running" || t.reviewing() {
			blocked = false
		}
	}
	if blocked && decision && len(ready) > 0 && len(ready) < len(all) {
		complete := true
		for _, t := range b.Tasks {
			if slices.Contains(all, t.ID) && !t.hasReceipt() {
				complete = false
			}
		}
		if !complete {
			if _, e := b.track(tx, ready, "results", false); e != nil {
				return e
			}
		}
	}
	for _, condition := range []string{"results", "decision"} {
		if _, e := b.track(tx, all, condition, b.Contract == 0); e != nil {
			return e
		}
	}
	rows, e := tx.Query("SELECT id,selection,condition FROM bot_watches WHERE batch=? AND version=? AND scope=? AND watermark<? AND state!='obsolete'", b.ID, b.Version, b.Authorization, b.Revision)
	if e != nil {
		return e
	}
	type subset struct{ id, selection, condition string }
	var rest []subset
	for rows.Next() {
		var r subset
		if e = rows.Scan(&r.id, &r.selection, &r.condition); e != nil {
			rows.Close()
			return e
		}
		rest = append(rest, r)
	}
	if e = rows.Err(); e != nil {
		rows.Close()
		return e
	}
	rows.Close()
	for _, r := range rest {
		var ids []string
		if json.Unmarshal([]byte(r.selection), &ids) != nil {
			return stale
		}
		if _, e = b.track(tx, ids, r.condition, true); e == stale {
			_, e = tx.Exec("UPDATE bot_watches SET state='obsolete' WHERE id=?", r.id)
		}
		if e != nil {
			return e
		}
	}
	return nil
}

// Called under s.mu after a committed transition. Coalesce consecutive writes.
func (s *Service) signalBot() {
	if !s.loaded || s.closed || s.broken || s.notifying {
		return
	}
	s.notifying = true
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		s.mu.Lock()
		defer s.mu.Unlock()
		s.notifying = false
		if s.closed || s.broken {
			return
		}
		tx, e := s.db.Begin()
		if e != nil {
			return
		}
		defer tx.Rollback()
		if _, e = tx.Exec(`INSERT OR IGNORE INTO bot_messages(id,conversation,kind,body,ref)
 SELECT 'wake-'||id,conversation,'activity',CASE condition WHEN 'decision' THEN '需要决定 · 仅等待相关任务' ELSE '结果已收齐 · 唤醒主控' END,batch
 FROM bot_wakes WHERE state='pending' ORDER BY seq`); e != nil {
			return
		}
		if _, e = tx.Exec("UPDATE bot_wakes SET state=CASE condition WHEN 'results' THEN 'ready' ELSE 'notified' END WHERE state='pending'"); e != nil {
			return
		}
		if e = tx.Commit(); e != nil {
			return
		}
		s.scheduleFacts()
		s.scheduleReports()
	}()
}

// Reserve in caller order before reading context. A worker never holds this slot.
// Fresh input already queued on a conversation has priority over background reports.
func (s *Service) reserveTurn(topic string) (chan struct{}, chan struct{}) {
	if s.turnTail == nil {
		s.turnTail = make(map[string]chan struct{})
	}
	prior := s.turnTail[topic]
	done := make(chan struct{})
	s.turnTail[topic] = done
	return prior, done
}
func (s *Service) releaseTurn(topic string, done chan struct{}) {
	if done == nil {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.turnTail[topic] == done {
		delete(s.turnTail, topic)
	}
	close(done)
	s.signalBot()
}
