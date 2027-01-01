package live

import (
	"context"
	"database/sql"
	"encoding/json"
	"time"
)

// Re-delivery is a push to the previously proven remote head. It can never
// invoke git mr. The durable action is reserved before touching Git.
func (s *Service) nextWorkPush() {
	var id, ticket, raw string
	if s.db.QueryRow("SELECT id,ticket,data FROM bot_actions WHERE state='verified' ORDER BY rowid LIMIT 1").Scan(&id, &ticket, &raw) != nil {
		return
	}
	var events []sourceEvent
	b, t, err := readTicketTask(s.db, ticket)
	a := s.sessions[t.SessionID]
	if err != nil || a == nil || !s.claimValid(b) || !validContinuation(s.db, id, b, t) || json.Unmarshal([]byte(raw), &events) != nil || len(events) == 0 || t.Continuation != id || t.State != "verified" || t.Review == nil || t.Review.Validation != "passed" || a.Workspace != t.Workspace || !a.validTree() {
		s.db.Exec("UPDATE bot_actions SET state='review' WHERE id=?", id)
		return
	}
	if a.ExecutionID != "" || a.shipping() || a.State != "ready" {
		return
	}
	var facts []WorkerFact
	for _, f := range t.Evidence {
		if f.ExecutionID == t.ExecutionID {
			facts = append(facts, f)
		}
	}
	files, test := workerFiles(t.Workspace, facts)
	first := events[0]
	head, _ := gitAt(t.Workspace, "rev-parse", "HEAD")
	if len(files) == 0 || test.Exit != 0 || test.Snapshot == "" || head != first.Head || first.Target != b.Target || first.Branch != t.Branch || first.Branch == first.Target {
		s.db.Exec("UPDATE bot_actions SET state='review' WHERE id=?", id)
		return
	}
	r := GitReceipt{Execution: uid(), Files: fileSet(files), Plan: GitPlan{Method: "push", Target: t.Branch}, Verification: &test, Origin: b.Origin, Branch: t.Branch, Head: head, Stage: "git", RecheckTarget: b.Target}
	if _, err = s.db.Exec("INSERT INTO bot_effects VALUES(?,?,?,'push','sending',?)", id, ticket, id, string(encode(r))); err != nil {
		return
	}
	s.db.Exec("UPDATE bot_actions SET state='pushing' WHERE id=?", id)
	a.State = "delivering"
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		allowed := func() bool {
			s.mu.Lock()
			defer s.mu.Unlock()
			if s.closed || s.broken || !s.claimValid(b) {
				return false
			}
			current, e := batchFrom(s.db, b.ID)
			return e == nil && current.Revision == b.Revision && current.State != "paused" && a.ExecutionID == "" && a.State == "delivering"
		}
		save := func(v GitReceipt) bool {
			_, e := s.db.Exec("UPDATE bot_effects SET data=? WHERE id=? AND state='sending'", string(encode(v)), id)
			return e == nil
		}
		r.RecheckBase, err = remoteHead(t.Workspace, b.Target)
		r.Stage, r.Note = "stopped", "未能核对检视目标"
		if err == nil && allowed() {
			r.Stage, r.Note = deliverGitChecked(t.Workspace, &r, "fix: address review for "+first.Resource, files, save, allowed)
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.closed {
			return
		}
		a.State = "ready"
		defer s.commit(a, nil)
		current, e := batchFrom(s.db, b.ID)
		if e != nil || current.Revision != b.Revision || !s.claimValid(b) {
			r.Stage = "unknown"
		}
		tx, e := s.db.Begin()
		if e != nil {
			return
		}
		defer tx.Rollback()
		if _, e = tx.Exec("UPDATE bot_effects SET state=?,data=? WHERE id=?", r.Stage, string(encode(r)), id); e != nil {
			return
		}
		if _, e = tx.Exec("UPDATE bot_actions SET state=? WHERE id=?", r.Stage, id); e != nil {
			return
		}
		note := "原分支更新待核对，未自动重试"
		if r.Stage == "done" {
			v := current.Tasks[0].Review
			v.Commit, v.Push, v.MR, v.Delivery, v.Note = r.Commit, r.Push, first.Resource, "done", "原分支已更新"
			v.Version++
			if goal := current.Tasks[0].Ticket; goal != nil {
				goal.Waiting = "已更新原分支 · 等待平台检视"
				goal.Revision++
				if _, e = tx.Exec("UPDATE bot_tickets SET data=?,revision=? WHERE id=?", string(encode(goal)), goal.Revision, goal.ID); e != nil {
					return
				}
			}
			current.Tasks[0].Summary = "原分支已更新 · " + first.Resource
			if e = current.save(tx); e != nil {
				return
			}
			note = current.Tasks[0].Summary
			for _, evt := range events {
				ref := digest(encode([]string{id, evt.ID, evt.Revision}))
				proof := replyWork{MR: evt.Resource, Comment: evt.ID, Version: evt.Revision, Commit: r.Commit, Request: ref, Message: "已修复并通过项目验证，更新至 " + r.Commit}
				if _, e = tx.Exec("INSERT INTO bot_effects VALUES(?,?,?,'reply','queued',?)", ref, ticket, id, string(encode(proof))); e != nil {
					return
				}
			}
		}
		if addMessage(tx, uid(), b.ConversationID, "activity", note, b.ID) == nil {
			tx.Commit()
		}
	}()
}

type replyWork struct {
	MR      string `json:"mr"`
	Comment string `json:"comment"`
	Version string `json:"version"`
	Commit  string `json:"commit"`
	Request string `json:"requestId"`
	Message string `json:"message"`
}

// A reply is never blindly replayed. A lost acknowledgement schedules only
// a read of the same idempotency key, including after a same-version restart.
func (s *Service) nextWorkReply() {
	var id, ticket, state, data string
	if s.db.QueryRow(`SELECT id,ticket,state,data FROM bot_effects WHERE kind='reply' AND state IN ('queued','unknown')
 AND ticket NOT IN (SELECT ticket FROM bot_effects WHERE state='sending') ORDER BY rowid LIMIT 1`).Scan(&id, &ticket, &state, &data) != nil {
		return
	}
	var r replyWork
	b, t, e := readTicketTask(s.db, ticket)
	v, ve := workView(s.db, b.BotID)
	bot, be := s.bot(b.BotID)
	if e != nil || ve != nil || be != nil || json.Unmarshal([]byte(data), &r) != nil || !s.claimValid(b) || v.Scope.Reply == "" || t.Review == nil || t.Review.Commit != r.Commit || t.Review.MR != r.MR {
		s.db.Exec("UPDATE bot_effects SET state='review' WHERE id=?", id)
		if e == nil {
			addWorkActivity(s.db, b, "检视回复待核对 · 请确认服务具备受控回复与回读能力")
		}
		return
	}
	if _, e = s.db.Exec("UPDATE bot_effects SET state='sending' WHERE id=?", id); e != nil {
		return
	}
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		ctx, cancel := context.WithTimeout(context.Background(), 40*time.Second)
		defer cancel()
		src := sourcesForBot(bot)[v.Scope.Server]
		outcome := "review"
		if src.Source == v.Scope.Source {
			if p, e := connectBotSource(ctx, src); e == nil {
				defer p.close()
				catalog, _, write, read := catalogIdentity(src, p)
				if catalog == v.Scope.Catalog && write != "" && read != "" {
					s.mu.Lock()
					ok := !s.closed && s.claimValid(b)
					s.mu.Unlock()
					if ok && state == "queued" {
						var result object
						_ = p.call("tools/call", object{"name": write, "arguments": r}, &result)
					}
					var result struct {
						StructuredContent replyWork
						IsError           bool
					}
					if ok && p.call("tools/call", object{"name": read, "arguments": object{"mr": r.MR, "comment": r.Comment, "requestId": id}}, &result) == nil && !result.IsError && result.StructuredContent == r {
						outcome = "done"
					}
				}
			}
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.closed {
			return
		}
		s.db.Exec("UPDATE bot_effects SET state=? WHERE id=?", outcome, id)
		msg := "未确认回复结果 · 请核对平台，不自动重发"
		if outcome == "done" {
			msg = "检视回复已回读 · " + r.MR
		}
		addWorkActivity(s.db, b, msg)
	}()
}
func addWorkActivity(db interface {
	Exec(string, ...any) (sql.Result, error)
}, b Batch, msg string) {
	_, _ = db.Exec("INSERT INTO bot_messages(id,conversation,kind,body,ref) VALUES(?,?,'activity',?,?)", uid(), b.ConversationID, msg, b.ID)
}
