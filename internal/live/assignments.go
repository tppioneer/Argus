package live

import (
	"database/sql"
	"strings"
)

// One record per execution, with the latest evidence for that round.
// Earlier snapshots remain immutable in bot_revisions.
const assignmentSchema = `
CREATE TABLE bot_assignments(
 ticket TEXT NOT NULL REFERENCES bot_tickets(id), execution TEXT NOT NULL,
 session TEXT NOT NULL, state TEXT NOT NULL, workspace TEXT NOT NULL,
 revision INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(ticket,execution));
CREATE UNIQUE INDEX one_ticket_writer ON bot_assignments(ticket) WHERE workspace!='' AND state='active';
CREATE UNIQUE INDEX one_branch_writer ON bot_assignments(workspace) WHERE workspace!='' AND state='active';
`

func (t Task) holdsResources() bool {
	return t.Ticket != nil && t.Ticket.State == "open" && (t.Ticket.Goal == "merge" || t.Ticket.Goal == "closure")
}

func (b Batch) recordRound(tx *sql.Tx, t Task) error {
	if t.ExecutionID == "" || t.SessionID == "" || t.Ticket == nil {
		return nil
	}
	state := "settled"
	switch {
	case t.reviewing() || t.awaitingGoal() || t.State == "running" || t.State == "checking":
		state = "active"
	case t.State == "interrupted" || t.State == "unconfirmed" || t.State == "failed":
		state = "interrupted"
	}
	key := ""
	if t.Mode != "read" && t.Branch != "" {
		repo := b.RepoKey
		if repo == "" {
			repo = b.ProjectID
		}
		key = digest(encode([]string{repo, strings.ToLower(t.Branch)}))
	}
	_, err := tx.Exec(`INSERT INTO bot_assignments VALUES(?,?,?,?,?,?,?)
 ON CONFLICT(ticket,execution) DO UPDATE SET state=excluded.state,revision=excluded.revision,data=excluded.data,workspace=excluded.workspace
 WHERE bot_assignments.session=excluded.session AND excluded.revision>=bot_assignments.revision`, t.Ticket.ID, t.ExecutionID, t.SessionID, state, key, b.Revision+1, string(encode(t)))
	return err
}

func migrateRounds(tx *sql.Tx) error {
	_, e := tx.Exec(`INSERT INTO bot_assignments
 SELECT k.id, json_extract(t.value,'$.ExecutionID'),json_extract(t.value,'$.SessionID'),'historical','',r.revision,t.value
 FROM bot_revisions r,json_each(r.data,'$.Tasks') t JOIN bot_tickets k ON k.batch=r.batch AND k.task=json_extract(t.value,'$.ID')
 WHERE coalesce(json_extract(t.value,'$.ExecutionID'),'')<>'' AND coalesce(json_extract(t.value,'$.SessionID'),'')<>''
 ORDER BY r.revision
 ON CONFLICT(ticket,execution) DO UPDATE SET data=excluded.data,revision=excluded.revision`)
	return e
}

const openFollowSQL = "json_extract(data,'$.State')='open' AND json_extract(data,'$.Goal') IN ('merge','closure')"
