package live

import (
	"database/sql"
	"strings"
	"time"
)

const intakeSchema = `
CREATE TABLE bot_incoming(
 seq INTEGER PRIMARY KEY, receipt TEXT NOT NULL UNIQUE, instance TEXT NOT NULL, account TEXT NOT NULL,
 event TEXT NOT NULL, revision TEXT NOT NULL, received INTEGER NOT NULL, data TEXT NOT NULL,
 UNIQUE(instance,account,event,revision));
CREATE TABLE bot_offsets(partition TEXT PRIMARY KEY, cursor TEXT NOT NULL);
CREATE TABLE bot_routes(
 receipt TEXT NOT NULL REFERENCES bot_incoming(receipt), binding TEXT NOT NULL, state TEXT NOT NULL,
 ticket TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL DEFAULT '', PRIMARY KEY(receipt,binding));
CREATE INDEX routes_pending ON bot_routes(state, binding);
`

// Only the authenticated receiver supplies the source. No external fields
// select a Bot, task, installation, permission, cursor partition or account.
type producer struct{ instance, account, filter string }
type sourceEvent struct {
	Reference  string   `json:"reference,omitempty"`
	Assignee   string   `json:"assignee,omitempty"`
	ID         string   `json:"eventId"`
	Revision   string   `json:"revision"`
	Type       string   `json:"type"`
	OccurredAt string   `json:"occurredAt"`
	Actor      string   `json:"actor"`
	Thread     string   `json:"threadId"`
	Resource   string   `json:"resource"`
	Summary    string   `json:"summary"`
	Evidence   []string `json:"evidence,omitempty"`
	Repo       string   `json:"repo,omitempty"`
	Head       string   `json:"sha,omitempty"`
	Branch     string   `json:"branch,omitempty"`
	Target     string   `json:"target,omitempty"`
	Parent     string   `json:"parent,omitempty"`
	Status     string   `json:"status,omitempty"`
}
type intakeAck struct {
	Receipt string `json:"receipt"`
	Status  string `json:"status"`
}

func (p producer) partition() string {
	return digest(encode([]string{p.instance, p.account, p.filter}))
}
func (p producer) cursor(db dbReader) (string, error) {
	var c string
	err := db.QueryRow("SELECT cursor FROM bot_offsets WHERE partition=?", p.partition()).Scan(&c)
	if err == sql.ErrNoRows {
		return "", nil
	}
	return c, err
}

func (p producer) record(tx *sql.Tx, e sourceEvent, bindings []string) (intakeAck, error) {
	raw := encode(e)
	if p.instance == "" || p.account == "" || len(raw) > 128*1024 || strings.TrimSpace(e.ID) == "" || e.Revision == "" || e.Type == "" || e.Resource == "" || len(bindings) == 0 {
		return intakeAck{}, stale
	}
	key := digest(encode([]string{p.instance, p.account, e.ID, e.Revision}))
	r, err := tx.Exec(`INSERT INTO bot_incoming(receipt,instance,account,event,revision,received,data)
 VALUES(?,?,?,?,?,?,?) ON CONFLICT(instance,account,event,revision) DO NOTHING`, key, p.instance, p.account, e.ID, e.Revision, time.Now().UnixMilli(), string(raw))
	if err != nil {
		return intakeAck{}, err
	}
	n, err := r.RowsAffected()
	if err != nil {
		return intakeAck{}, err
	}
	ack := intakeAck{key, "accepted"}
	if n == 0 {
		var prior string
		if err = tx.QueryRow("SELECT data FROM bot_incoming WHERE receipt=?", key).Scan(&prior); err != nil || prior != string(raw) {
			return intakeAck{}, stale
		}
		ack.Status = "duplicate"
	}
	for _, binding := range bindings {
		if _, err = tx.Exec("INSERT INTO bot_routes(receipt,binding,state) VALUES(?,?,'received') ON CONFLICT DO NOTHING", key, binding); err != nil {
			return intakeAck{}, err
		}
	}
	return ack, nil
}

// A pull acknowledges the entire page or none of it. Pushes have no offset.
func (p producer) accept(db *sql.DB, events []sourceEvent, bindings []string, from, to string) ([]intakeAck, error) {
	if len(events) > 500 || len(to) > 4096 {
		return nil, stale
	}
	tx, err := db.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	if to != "" || from != "" {
		current, err := p.cursor(tx)
		if err != nil {
			return nil, err
		}
		if current != from && current != to {
			return nil, stale
		}
	}
	acks := make([]intakeAck, 0, len(events))
	for _, e := range events {
		ack, err := p.record(tx, e, bindings)
		if err != nil {
			return nil, err
		}
		if ack.Status == "accepted" && len(bindings) == 1 && bindings[0] == "observe" {
			v, e1 := loadEventSource(tx, p.instance)
			if e1 != nil || !v.Enabled || v.Account != p.account {
				return nil, stale
			}
			if e1 = routeObserved(tx, v, ack.Receipt, e); e1 != nil {
				return nil, e1
			}
		}
		acks = append(acks, ack)
	}
	if to != "" || from != "" {
		if _, err = tx.Exec("INSERT INTO bot_offsets VALUES(?,?) ON CONFLICT(partition) DO UPDATE SET cursor=excluded.cursor", p.partition(), to); err != nil {
			return nil, err
		}
	}
	if err = tx.Commit(); err != nil {
		return nil, err
	}
	return acks, nil
}

func recordFollow(tx *sql.Tx, b Batch, c FollowRequest, queued bool) error {
	for _, t := range b.Tasks {
		if t.ID != c.TaskID || t.Ticket == nil {
			continue
		}
		p := producer{"argus", "local", ""}
		ack, err := p.record(tx, sourceEvent{ID: c.ID, Revision: "1", Type: "follow", Actor: "user", Resource: t.Ticket.ID, Thread: c.ConversationID, Summary: c.Text}, []string{b.BotID})
		if err != nil {
			return err
		}
		if ack.Status != "accepted" {
			return stale
		}
		state := "linked"
		if queued {
			state = "queued"
		}
		_, err = tx.Exec("UPDATE bot_routes SET ticket=?,state=?,reason=? WHERE receipt=?", t.Ticket.ID, state, followScope(b, t), ack.Receipt)
		return err
	}
	return stale
}
