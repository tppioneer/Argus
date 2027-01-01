package live

import (
	"database/sql"
	"encoding/json"
	"strings"
)

// Resolve the destination from the recorded delivery, never from a URL
// supplied by the model alone. Each comment revision owns one receipt.
func (c *workCheck) follow(tx *sql.Tx, v workFact) (bool, error) {
	var ticket string
	if v.Target != c.Scope.Branch || c.Scope.Level != "mr" || v.MR == "" || !objectID.MatchString(v.Head) {
		return false, stale
	}
	e := tx.QueryRow(`SELECT o.ticket FROM bot_ownership o JOIN bot_batches b ON o.batch=b.id
 WHERE o.bot=? AND o.scope=? AND o.state='watch' AND json_extract(b.data,'$.Tasks[0].Review.MR')=?
 AND json_extract(b.data,'$.Tasks[0].Review.Commit')=? AND json_extract(b.data,'$.Tasks[0].Branch')=?`, c.Bot, c.Scope.Key, v.MR, v.Head, v.Branch).Scan(&ticket)
	if e == sql.ErrNoRows {
		return false, nil
	}
	if e != nil {
		return false, e
	}
	b, t, e := readTicketTask(tx, ticket)
	if e != nil || b.Origin != c.Scope.Origin || b.Target != v.Target || t.Ticket.State != "open" || t.Ticket.Goal != "merge" || !b.permits(t) {
		return false, stale
	}
	goal := *t.Ticket
	if v.Action == "merged" {
		goal.State, goal.Waiting, goal.Evidence = "completed", "", v.Proof
		if _, e = tx.Exec("UPDATE bot_ownership SET state='merged' WHERE ticket=?", ticket); e != nil {
			return false, e
		}
		if e = saveGoal(tx, b, goal); e != nil {
			return false, e
		}
		return true, addMessage(tx, uid(), c.Topic, "discussion", "平台已确认 "+v.MR+" 合入 "+v.Target+"。没有关闭原问题单。", b.ID)
	}
	if !canExplain(t) || v.Comment == "" || strings.TrimSpace(v.Summary) == "" {
		return false, stale
	}
	evt := sourceEvent{ID: v.Comment, Revision: v.Version, Resource: v.MR, Type: "review", Head: v.Head, Branch: v.Branch, Target: v.Target, Summary: v.Summary, Evidence: []string{v.Proof}}
	ack, e := (producer{c.Scope.Source, c.Scope.Account, ""}).record(tx, evt, []string{c.Bot})
	if e != nil || ack.Status != "accepted" {
		return false, e
	}
	// Collapse sibling comments on this revision into one worker turn.
	var action, existing string
	e = tx.QueryRow("SELECT id,data FROM bot_actions WHERE ticket=? AND state='queued'", ticket).Scan(&action, &existing)
	group := []sourceEvent{evt}
	if e == nil {
		if json.Unmarshal([]byte(existing), &group) != nil || len(group) == 0 || group[0].Head != v.Head {
			return false, stale
		}
		group = append(group, evt)
		_, e = tx.Exec("UPDATE bot_actions SET data=? WHERE id=?", string(encode(group)), action)
	} else if e == sql.ErrNoRows {
		_, e = tx.Exec("INSERT INTO bot_actions VALUES(?,?,?,?,'queued',?)", uid(), ticket, followScope(b, t), ack.Receipt, string(encode(group)))
	}
	if e != nil {
		return false, e
	}
	goal.Waiting = "已收到检视意见 · 等待原会话复验"
	if e = saveGoal(tx, b, goal); e != nil {
		return false, e
	}
	return true, addMessage(tx, uid(), c.Topic, "activity", "收到检视意见 · "+v.MR, b.ID)
}
