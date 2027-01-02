package live

import (
	"database/sql"
	"time"
)

func (a *session) transition(id, state string) {
	if id == "" {
		return
	}
	a.observeTurn(id, state)
	if id == a.ExecutionID {
		a.latestFailed = state == "failed"
		a.latestCompleted = false
		if state == "starting" || state == "connecting" {
			a.steps = nil
			a.startedAt = time.Now().UnixMilli()
		}
		// Only a successful turn with a final reply can advance the window's
		// unread cursor. Imported items and streamed fragments never do.
		if state == "completed" && a.State != "stopping" && a.Turn != "" {
			for j := len(a.Items) - 1; j >= 0; j-- {
				it := a.Items[j]
				if it.Turn == a.Turn && it.Role == "assistant" && it.State == "complete" && it.Text != "" {
					a.latestReply = id
					a.latestCompleted = true
					a.learn(id)
					if a.startedAt > 0 {
						a.Items[j].ElapsedMs = time.Now().UnixMilli() - a.startedAt
						a.dirty[j] = true
					}
					break
				}
			}
		}
		a.finishSelection(state)
	}
	if a.states == nil {
		a.states = map[string]string{}
	}
	a.states[id] = state
}

func (a *session) persistExecution(tx *sql.Tx, c *Command) error {
	// Previously queued user intents from v1 have no execution until released.
	if a.ExecutionID != "" && a.State == "starting" && (c == nil || c.Action == "continue") {
		for _, it := range a.Items {
			if it.ExecutionID == a.ExecutionID && it.State == "sending" && it.Role == "user" {
				result, err := tx.Exec("INSERT INTO executions(execution_id,project_id,session_id,command_id,state) VALUES(?,?,?,?,?) ON CONFLICT(execution_id) DO NOTHING", it.ExecutionID, a.ProjectID, a.ID, it.ID, "starting")
				if err != nil {
					return err
				}
				if n, err := result.RowsAffected(); err != nil {
					return err
				} else if n > 0 {
					if err = a.recordState(tx, it.ExecutionID, "starting", 1); err != nil {
						return err
					}
				}
				if _, err := tx.Exec("INSERT INTO command_bindings VALUES(?,?) ON CONFLICT(command_id) DO NOTHING", it.ID, it.ExecutionID); err != nil {
					return err
				}
				break
			}
		}
	}
	if c != nil {
		id := a.ExecutionID
		if c.Action == "answer" {
			if d := a.decision(c.Target); d != nil {
				id = d.ExecutionID
			}
		}
		switch c.Action {
		case "editQueued", "moveQueued":
			for _, it := range a.Queue {
				if it.ID == c.Target {
					id = it.ExecutionID
					break
				}
			}
		case "new", "send", "enqueue":
			if c.Action == "enqueue" {
				id = a.Queue[len(a.Queue)-1].ExecutionID
			}
			if _, err := tx.Exec("INSERT INTO executions(execution_id,project_id,session_id,command_id,state) VALUES(?,?,?,?,?)", id, a.ProjectID, a.ID, c.ID, "queued"); err != nil {
				return err
			}
			if err := a.recordState(tx, id, "queued", 1); err != nil {
				return err
			}
		}
		if id != "" {
			if _, err := tx.Exec("INSERT INTO command_bindings VALUES(?,?)", c.ID, id); err != nil {
				return err
			}
		}
	}
	if a.ExecutionID != "" && a.Turn != "" {
		if _, err := tx.Exec("INSERT INTO native_turns VALUES(?,?,?) ON CONFLICT(execution_id,thread_id,turn_id) DO NOTHING", a.ExecutionID, a.Thread, a.Turn); err != nil {
			return err
		}
		if a.waiting() {
			a.transition(a.ExecutionID, "waiting_input")
		} else {
			a.transition(a.ExecutionID, a.State)
		}
	}
	for id, state := range a.states {
		var revision int
		err := tx.QueryRow("UPDATE executions SET state=?,revision=revision+1 WHERE execution_id=? AND state<>? RETURNING revision", state, id, state).Scan(&revision)
		if err == sql.ErrNoRows {
			continue
		}
		if err != nil {
			return err
		}
		if err = a.recordState(tx, id, state, revision); err != nil {
			return err
		}
	}
	return nil
}
