package live

import (
	"database/sql"
	"encoding/json"
	"fmt"
)

// Ticket is the business outcome. The batch contains only its read projection.
// Batch completion and receipt collection never imply merge or issue closure.
type Ticket struct {
	ID, Goal, State, Waiting, Evidence string
	Revision                           int
}

const ticketSchema = `
CREATE TABLE bot_tickets(
 id TEXT PRIMARY KEY, project TEXT NOT NULL, bot TEXT NOT NULL, topic TEXT NOT NULL,
 batch TEXT NOT NULL, task TEXT NOT NULL, plan INTEGER NOT NULL, revision INTEGER NOT NULL,
 data TEXT NOT NULL, UNIQUE(batch,task));
CREATE INDEX tickets_by_owner ON bot_tickets(bot,topic);
`

func taskGoal(t Task) string {
	if t.Mandate != nil {
		return t.Mandate.Outcome
	}
	switch t.Mode {
	case "mr":
		return "review"
	case "push", "commit":
		return t.Mode
	case "verify":
		return "local"
	}
	if t.State == "verified" {
		return "local"
	}
	return "analyze"
}

func (v *Ticket) reconcile(t Task) {
	if t.Readback != "" && t.Readback == t.ExecutionID && v.State == "completed" {
		return
	}
	if v.State == "stopped" || v.State == "cancelled" {
		return
	}
	if t.State == "cancelled" {
		v.State = "cancelled"
		v.Waiting = ""
		return
	}
	if v.Goal == "merge" || v.Goal == "closure" {
		return
	}
	v.State, v.Waiting, v.Evidence = "open", "", ""
	if t.verdict() == "missing" || t.verdict() == "decision" {
		v.Waiting = "等待核对复核结论"
		return
	}
	if t.Goal != nil && t.hasReceipt() && t.verdict() == "" {
		v.Waiting = "等待主控复核"
		return
	}
	if t.Rule != nil && t.Rule.State == "pending" || t.State == reviewState && !(t.satisfied() && t.Review != nil && t.Review.Native && t.Review.Delivery == "done") {
		v.Waiting = "等待决定"
		return
	}
	if t.reviewing() || t.ResultID == "" {
		return
	}
	switch v.Goal {
	case "analyze":
		if t.State == "analyzed" {
			v.Evidence = t.ResultID
		}
	case "local":
		if t.State == "verified" {
			v.Evidence = t.ResultID
		}
	case "commit", "push", "review":
		if r := t.Review; r != nil && r.Result == t.ResultID && r.Delivery == "done" {
			switch v.Goal {
			case "commit":
				v.Evidence = r.Commit
			case "push":
				v.Evidence = r.Push
			case "review":
				v.Evidence = r.MR
			}
		}
		if v.Evidence == "" {
			v.Waiting = "等待交付核验"
		}
	}
	if v.Evidence != "" {
		v.State = "completed"
	}
}

// The caller owns the batch revision transaction. Never source grants from
// a UI projection. A separate revision keeps stale task operations detectable.
func (b *Batch) syncTickets(tx *sql.Tx) error {
	if len(b.Tasks) == 0 {
		return nil
	}
	topic := b.ConversationID
	if topic == "" {
		err := tx.QueryRow("SELECT conversation FROM bot_links WHERE batch=?", b.ID).Scan(&topic)
		if err != nil {
			return err
		}
	}
	for i := range b.Tasks {
		t := &b.Tasks[i]
		if t.ID == "" {
			continue
		}
		var raw []byte
		var v Ticket
		err := tx.QueryRow("SELECT data FROM bot_tickets WHERE batch=? AND task=? AND project=? AND bot=? AND topic=?", b.ID, t.ID, b.ProjectID, b.BotID, topic).Scan(&raw)
		if err == sql.ErrNoRows {
			v = Ticket{ID: digest(encode([]string{b.ProjectID, b.BotID, b.ID, t.ID})), Goal: taskGoal(*t), State: "open"}
		} else if err != nil {
			return err
		} else if json.Unmarshal(raw, &v) != nil {
			return stale
		}
		before := v
		if t.Continuation != "" && t.State != "running" && !t.reviewing() && v.State == "open" {
			state := "review"
			if t.State == "verified" && t.Review != nil && t.Review.Result == t.ResultID && t.Review.Validation == "passed" {
				state = "observed"
			}
			res, e := tx.Exec("UPDATE bot_actions SET state=? WHERE id=? AND state IN ('sending','sent')", state, t.Continuation)
			if e != nil {
				return e
			}
			if n, _ := res.RowsAffected(); n == 1 {
				v.Waiting = "等待核对续办结果"
				if state == "observed" {
					v.Waiting = "复验通过 · 等待平台核对"
				}
			}
		}
		if v.Goal != "merge" && v.Goal != "closure" {
			v.Goal = taskGoal(*t)
		}
		v.reconcile(*t)
		if b.Claim != "" && t.Mode == "mr" && t.Review != nil && t.Review.MR != "" && t.Review.Delivery == "done" && v.Goal != "merge" {
			v.Goal, v.State, v.Waiting, v.Evidence = "merge", "open", "等待平台检视", t.Review.MR
			if _, e := tx.Exec("UPDATE bot_ownership SET state='watch' WHERE batch=?", b.ID); e != nil {
				return e
			}
		}
		if v != before || v.Revision == 0 {
			v.Revision++
			r, e := tx.Exec(`INSERT INTO bot_tickets VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,revision=excluded.revision,plan=excluded.plan WHERE bot_tickets.revision=excluded.revision-1`, v.ID, b.ProjectID, b.BotID, topic, b.ID, t.ID, b.Version, v.Revision, string(encode(v)))
			if e != nil {
				return e
			}
			if n, e := r.RowsAffected(); e != nil || n != 1 {
				return stale
			}
		}
		t.Ticket = &v
		if e := b.recordRound(tx, *t); e != nil {
			return e
		}
	}
	return nil
}

// Rebuild compatibility views without replaying Batch.save, watches or chat.
func migrateTickets(tx *sql.Tx) error {
	rows, err := tx.Query("SELECT id FROM bot_batches ORDER BY rowid")
	if err != nil {
		return err
	}
	var ids []string
	for rows.Next() {
		var id string
		if err = rows.Scan(&id); err != nil {
			rows.Close()
			return err
		}
		ids = append(ids, id)
	}
	if err = rows.Err(); err != nil {
		return err
	}
	rows.Close()
	for _, id := range ids {
		b, e := batchFrom(tx, id)
		if e != nil {
			return e
		}
		if len(b.Tasks) == 0 {
			continue
		}
		if e = b.syncTickets(tx); e != nil {
			return e
		}
		for i, t := range b.Tasks {
			if t.Ticket == nil {
				continue
			}
			if _, e = tx.Exec("UPDATE bot_batches SET data=json_set(data,?,json(?)) WHERE id=?", fmt.Sprintf("$.Tasks[%d].Ticket", i), string(encode(t.Ticket)), id); e != nil {
				return e
			}
		}
	}
	return nil
}

func readTicketTask(db dbReader, id string) (Batch, Task, error) {
	var batch, task, bot, project string
	err := db.QueryRow("SELECT batch,task,bot,project FROM bot_tickets WHERE id=?", id).Scan(&batch, &task, &bot, &project)
	if err != nil {
		return Batch{}, Task{}, err
	}
	b, err := batchFrom(db, batch)
	if err == nil && b.BotID == bot && b.ProjectID == project {
		for _, t := range b.Tasks {
			if t.ID == task && t.Ticket != nil && t.Ticket.ID == id {
				return b, t, nil
			}
		}
	}
	return Batch{}, Task{}, stale
}
