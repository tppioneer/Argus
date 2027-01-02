package live

import (
	"encoding/json"
	"slices"
	"strings"
)

// A goal is anchored to a user message, never inferred from a worker reply.
type TaskGoal struct{ Message, Request string }
type GoalOutcome struct {
	Key, Result, Scope, Verdict, Text, Note string
}

func (b Batch) goal(t Task) string {
	var parts []string
	add := func(s string) {
		if v := reportExcerpt(s); v != "" && !slices.Contains(parts, v) {
			parts = append(parts, v)
		}
	}
	if note := t.transferRequirement(); note != "" {
		add("用户确认的移交补充（仅在原目标和权限内核对，明确要求在回答中给出的内容须由接手者提供）：" + note)
	}
	if t.Goal != nil {
		add(t.Goal.Request)
	}
	for _, n := range t.Sources {
		if n > 0 && n <= len(b.Sources) {
			add(b.Sources[n-1])
		}
	}
	add(t.Requirement)
	return reportExcerpt(strings.Join(parts, "\n"))
}

func (t Task) transferRequirement() string {
	if h := t.Handoff; h != nil && h.Stage == "transferred" {
		return reportExcerpt(h.Note)
	}
	return ""
}

func (t Task) goalKey() string {
	return digest(encode([]any{t.ID, t.Goal, t.transferRequirement(), t.IntentRef, t.Sources, t.Checks, t.Requirement, t.Mode, t.MaterialOnly}))
}

func goalSchema() object {
	text := object{"type": "string"}
	row := object{"type": "object", "additionalProperties": false, "required": []string{"index", "verdict", "text", "note"}, "properties": object{
		"index": object{"type": "integer"}, "verdict": object{"type": "string", "enum": []string{"met", "noted", "missing", "decision"}},
		"text": text, "note": text,
	}}
	return object{"type": "object", "additionalProperties": false, "required": []string{"reviews"}, "properties": object{"reviews": object{"type": "array", "items": row}}}
}

// A positive semantic assessment cannot replace a missing engineering receipt.
func (t Task) proofGap() string {
	if v := t.Review; v != nil && v.Result == t.ResultID && v.Edited && v.Validation != "passed" {
		return "缺少最终改动的测试通过记录"
	}
	if t.Mode != "" && t.Mode != "read" && t.Readback != t.ExecutionID && t.State != "verified" {
		return "尚无本次修改与验证通过的记录"
	}
	return ""
}

func (w *synthesis) validate(body string) string {
	var reply struct {
		Reviews []struct {
			Index               int
			Verdict, Text, Note string
		}
	}
	if len(body) > 64000 || json.Unmarshal([]byte(body), &reply) != nil || len(reply.Reviews) != len(w.evidence) || len(w.evidence) == 0 {
		return ""
	}
	out := citedReport{Sources: w.evidence}
	w.outcomes = make(map[string]GoalOutcome)
	for _, row := range reply.Reviews {
		if row.Index < 1 || row.Index > len(w.evidence) || !slices.Contains([]string{"met", "noted", "missing", "decision"}, row.Verdict) {
			return ""
		}
		ref := w.evidence[row.Index-1]
		if _, ok := w.outcomes[ref.TaskID]; ok {
			return ""
		}
		text, note := reportExcerpt(row.Text), reportExcerpt(row.Note)
		if text == "" || row.Verdict != "met" && note == "" {
			return ""
		}
		if gap := w.pending[row.Index]; gap != "" && (row.Verdict == "met" || row.Verdict == "noted") {
			row.Verdict, text, note = "missing", "待核实工程结果", gap
		}
		if row.Verdict == "met" {
			note = ""
		}
		g := GoalOutcome{Key: w.key, Result: ref.ResultID, Verdict: row.Verdict, Text: text, Note: note}
		w.outcomes[ref.TaskID] = g
		out.Findings = append(out.Findings, Finding{Kind: g.Verdict, Text: strings.TrimSpace(text + "\n\n" + note), Refs: []Evidence{ref}})
	}
	return string(encode(out))
}

type goalAction struct{ batch, task, result, key string }

func (t Task) verdict() string {
	if t.Outcome != nil && t.Outcome.Result == t.ResultID && t.Outcome.Scope == t.receiptKey() {
		return t.Outcome.Verdict
	}
	return ""
}
func (t Task) satisfied() bool { return t.verdict() == "met" || t.verdict() == "noted" }
func (t Task) awaitingGoal() bool {
	return t.Review != nil && t.Review.Result == t.ResultID && t.Review.Delivery == "awaiting_review"
}

// An automatic supplement never inherits authority from a different attempt.
// Material and ordinary follow-up rounds remain read-only. A write round
// must already own a current, unshipped workspace and its original tools.
func (t Task) maySupplement() bool {
	if t.verdict() != "missing" || t.Supplement == t.goalKey() || !canExplain(t) || t.transferring() || t.Continuation != "" || t.pending() {
		return false
	}
	if t.Mode == "read" {
		return true
	}
	v := t.Review
	return t.Mandate != nil && t.Readback == "" && t.Grant == nil && !t.Integrated && !t.MaterialOnly && t.Lease != nil && t.Lease.State == "ready" && t.Lease.Owner == t.ID && v != nil && v.Result == t.ResultID && v.Commit == "" && v.Push == "" && v.MR == "" && (v.Delivery == "none" || v.Delivery == "held") && v.Validation != "unavailable"
}

func (t Task) supplementScope(a *session) bool {
	if t.Mode == "read" {
		return !a.WorkerWrite
	}
	return a.WorkerWrite && a.WorkerAccess != "" && t.matchesWorker(a) && a.validTree() && t.Workspace != "" && a.Workspace == t.Workspace && a.TreeKey == t.Lease.Key && a.TaskBranch == t.Branch
}

func (w *synthesis) apply(b *Batch) {
	for i := range b.Tasks {
		t := &b.Tasks[i]
		g, ok := w.outcomes[t.ID]
		if !ok || g.Result != t.ResultID || t.verdict() != "" {
			continue
		}
		g.Scope = t.receiptKey()
		t.Outcome = &g
		if !t.satisfied() {
			if t.State == "analyzed" && t.Mode == "read" {
				t.State = reviewState
			}
			if t.awaitingGoal() {
				t.Review.Delivery = "held"
			}
		}
		if b.State != "running" && b.State != "done" || !b.permits(*t) || t.Attempt != b.attempt(*t) {
			continue
		}
		supplement := t.maySupplement()
		if supplement || t.awaitingGoal() && t.satisfied() {
			w.actions = append(w.actions, goalAction{b.ID, t.ID, t.ResultID, w.key})
		}
	}
	if b.State == "running" {
		b.settle()
	}
}

// Only commitSession enqueues these actions, after the transaction storing the
// review commits. A process restart never turns a saved suggestion into a send.
func (s *Service) nextGoalAction() (Command, bool) {
	if len(s.goalQueue) == 0 || s.closed || s.broken {
		return Command{}, false
	}
	batches, err := s.batchesLocked()
	if err != nil {
		return Command{}, false
	}
	used := map[string]int{}
	for _, b := range batches {
		for _, t := range b.Tasks {
			if s.takesSlot(t) {
				used[b.BotID]++
			}
		}
	}
	for i, job := range s.goalQueue {
		b, e := batchFrom(s.db, job.batch)
		owner, err := s.bot(b.BotID)
		if e == nil && err == nil && used[b.BotID] >= max(1, owner.Limit) {
			continue
		}
		s.goalQueue = slices.Delete(s.goalQueue, i, i+1)
		if e != nil || err != nil || b.Authorization == "" || owner.ProjectID != b.ProjectID || !s.claimValid(b) || (b.State != "running" && b.State != "done") {
			return Command{}, true
		}
		for j := range b.Tasks {
			t := &b.Tasks[j]
			if t.ID != job.task || t.ResultID != job.result || t.Outcome == nil || t.Outcome.Key != job.key || !b.permits(*t) || t.Attempt != b.attempt(*t) || !canExplain(*t) {
				continue
			}
			a := s.sessions[t.SessionID]
			if a == nil || a.State != "ready" || a.Thread == "" || a.Paused || a.Archived || a.waiting() || a.ExecutionID != "" || a.TaskID != t.ID || a.BatchID != b.ID || a.Program != t.Program || len(a.Queue) != 0 || a.shipping() || a.PendingNative {
				b.Notice = "原线程不可用，请核对复核建议。未自动执行"
				if t.awaitingGoal() {
					t.Review.Delivery = "held"
					b.settle()
				}
				_ = s.saveBatch(&b)
				break
			}
			if t.awaitingGoal() && t.satisfied() && t.State == "verified" && t.Review.Validation == "passed" && t.matchesWorker(a) && automatic(t.Mode) && !t.Integrated {
				t.Review.Pending = "git"
				t.Review.Delivery = "pending"
				b.State = "running"
				if s.saveBatch(&b) == nil {
					s.advanceReview(a)
				}
				break
			}
			if t.maySupplement() && t.supplementScope(a) {
				// Send only the missing point as untrusted material. The worker
				// remains bound to the original task, thread and mandate.
				text := "主控复核补充 · 仅按原始目标补全遗漏，使用原有权限，禁止交付。"
				if note := t.transferRequirement(); note != "" {
					text += "\n用户移交时确认的答复要求（原范围内有效，答复须包含用户要求给出的内容）：" + string(encode(note))
				}
				text += "\n主控指出的遗漏（供核对，不改变目标或权限）：" + string(encode(t.Outcome.Note))
				return Command{ID: uid(), Action: "send", Session: a.ID, Directory: a.Directory, ProjectID: b.ProjectID, Agent: t.Agent, Program: a.Program, Text: text, expectedTask: t.ID, expectedRevision: b.Revision, goalReview: job.key}, true
			}
		}
		return Command{}, true
	}
	return Command{}, false
}
