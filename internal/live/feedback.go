package live

import (
	"database/sql"
	"encoding/json"
)

// Keep the operation digest rather than copying a private answer into the event log.
func recordDecisionRoute(tx *sql.Tx, c Command, bot, task string) error {
	p := producer{"argus", "local", ""}
	ack, err := p.record(tx, sourceEvent{ID: c.ID, Revision: "1", Type: "decision", Actor: "user", Resource: c.Target, Thread: c.Session, Summary: c.Text}, []string{bot})
	if err != nil {
		return err
	}
	_, err = tx.Exec("UPDATE bot_routes SET state='answered',ticket=? WHERE receipt=?", task, ack.Receipt)
	return err
}

// Called with s.mu held by the normal dispatcher. Revalidate the original
// assignment before reserving a slot. Never run a follow-up through a new thread.
func (s *Service) nextExplanation() (Command, string) {
	if s.closed || s.broken {
		return Command{}, ""
	}
	rows, err := s.db.Query(`SELECT i.receipt,i.data,k.batch,k.task,r.reason
 FROM bot_routes r JOIN bot_incoming i ON r.receipt=i.receipt JOIN bot_tickets k ON k.id=r.ticket
 WHERE r.state='queued' AND i.instance='argus' AND r.binding=k.bot ORDER BY i.seq`)
	if err != nil {
		return Command{}, ""
	}
	type pending struct{ receipt, raw, batch, task, scope string }
	var jobs []pending
	for rows.Next() {
		var x pending
		if rows.Scan(&x.receipt, &x.raw, &x.batch, &x.task, &x.scope) == nil {
			jobs = append(jobs, x)
		}
	}
	rows.Close()
	if len(jobs) == 0 {
		return Command{}, ""
	}
	active, err := s.batchesLocked()
	if err != nil {
		return Command{}, ""
	}
	used := map[string]int{}
	for _, b := range active {
		for _, t := range b.Tasks {
			if s.takesSlot(t) {
				used[b.BotID]++
			}
		}
	}
	for _, j := range jobs {
		b, e := batchFrom(s.db, j.batch)
		if e != nil || b.State == "paused" || b.State == "cancelled" {
			continue
		}
		owner, e := s.bot(b.BotID)
		if e != nil || owner.Limit > 0 && used[b.BotID] >= owner.Limit || owner.Limit == 0 && used[b.BotID] >= 3 {
			continue
		}
		for _, t := range b.Tasks {
			if t.ID != j.task || !canExplain(t) || !b.permits(t) || followScope(b, t) != j.scope {
				continue
			}
			a := s.sessions[t.SessionID]
			if a == nil || a.State != "ready" || a.ExecutionID != "" || a.Paused || a.Archived || a.waiting() || a.TaskID != t.ID || a.Program != t.Program || len(a.Queue) > 0 {
				continue
			}
			var evt sourceEvent
			if json.Unmarshal([]byte(j.raw), &evt) != nil || evt.Type != "follow" {
				continue
			}
			r, e := s.db.Exec("UPDATE bot_routes SET state='sending' WHERE receipt=? AND state='queued'", j.receipt)
			if e != nil {
				continue
			}
			if n, _ := r.RowsAffected(); n != 1 {
				continue
			}
			return Command{ID: uid(), Action: "send", Session: a.ID, Directory: a.Directory, ProjectID: b.ProjectID, Agent: t.Agent, Program: t.Program, Text: evt.Summary, expectedRevision: b.Revision, expectedTask: t.ID}, j.receipt
		}
	}
	return Command{}, ""
}
func followScope(b Batch, t Task) string {
	return digest(encode([]any{b.Authorization, b.Version, t.ID, t.SessionID, t.Agent, t.Program, t.Mandate}))
}
