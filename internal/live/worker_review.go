package live

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"slices"
)

// WorkerReview is attached to an immutable execution result. Each revision
// is retained in bot_revisions along with its facts and original acceptance criteria.
type WorkerReview struct {
	Edited                                         bool `json:",omitempty"`
	Version                                        int
	Result, Validation, Delivery, Pending, Profile string
	Attempts                                       []string
	Commit, Push, MR, Note                         string
}

func (t Task) reviewing() bool {
	return t.Review != nil && t.Review.Result == t.ResultID && t.Review.Pending != ""
}
func (t Task) receiptKey() string {
	// A later delivery updates the receipt card, not the evidence that the
	// model already reviewed. Do not wake it again for a Git status change.
	facts := []any{t.goalKey(), t.Attempt, t.ResultID, t.Evidence}
	if v := t.Review; v != nil && v.Result == t.ResultID {
		facts = append(facts, v.Edited, v.Validation, v.Profile)
	}
	return digest(encode(facts))
}
func (t Task) reviewFacts() object {
	v := t.Review
	if v == nil || v.Result != t.ResultID {
		return nil
	}
	checks := []string{}
	for _, c := range t.Checks {
		checks = append(checks, reportExcerpt(c))
	}
	return object{"version": v.Version, "criteria": checks, "toolCount": len(t.Evidence), "validation": v.Validation, "supplements": len(v.Attempts), "delivery": v.Delivery, "commit": v.Commit, "pushed": v.Push != "", "mrRecorded": v.MR != "", "note": reportExcerpt(v.Note)}
}
func (t *Task) reviewExecution(a *session) {
	if t.Mandate == nil || a.WorkerAccess != t.Mandate.ID {
		return
	}
	v := &WorkerReview{Version: 1, Result: t.ResultID, Validation: "not_run", Delivery: "none"}
	if prev := t.Review; prev != nil {
		v.Version += prev.Version
		v.Attempts = slices.Clone(prev.Attempts)
	}
	t.Review = v
	var last *WorkerFact
	for _, f := range t.Evidence {
		if f.ExecutionID != t.ExecutionID {
			continue
		}
		switch f.Tool {
		case "repo_edit", "repo_remove", "repo_move":
			v.Edited = true
			last = nil
		case "repo_test":
			last = &f
		}
	}
	if !v.Edited {
		return
	}
	if last != nil {
		v.Validation = "failed"
		if last.Exit < 0 || last.Exit >= 125 {
			v.Validation = "unavailable"
		}
		if t.State == "verified" && last.Exit == 0 && last.Snapshot != "" {
			v.Validation = "passed"
			v.Profile = last.Check
			t.requestDelivery()
		}
		return
	}
	if t.Mode == "read" || t.State != reviewState || len(v.Attempts) >= min(2, t.Mandate.Budget) || !a.validTree() || a.Workspace == "" {
		return
	}
	for _, p := range [][2]string{{"go.mod", "go"}, {"package.json", "node"}, {"pyproject.toml", "python"}} {
		if st, e := os.Lstat(filepath.Join(a.Workspace, p[0])); e == nil && st.Mode().IsRegular() {
			v.Profile = p[1]
			break
		}
	}
	if v.Profile == "" {
		return
	}
	content := map[string]string{}
	for _, f := range t.Evidence {
		switch f.Tool {
		case "repo_edit":
			content[f.Path] = f.After
		case "repo_remove":
			content[f.Path] = ""
		case "repo_move":
			content[f.Path] = ""
			content[f.Destination] = f.After
		}
	}
	key := digest(encode([]any{t.Workspace, v.Profile, content}))
	if slices.Contains(v.Attempts, key) {
		return
	}
	v.Attempts = append(v.Attempts, key)
	v.Pending = "test"
}
func (t *Task) requestDelivery() {
	if t.Continuation == "" && automatic(t.Mode) && !t.Integrated {
		t.Review.Delivery = "awaiting_review"
	}
}
func (b *Batch) settle() {
	for _, t := range b.Tasks {
		if t.State != "deferred" && t.State != "cancelled" && (!t.hasReceipt() || t.awaitingGoal()) {
			return
		}
	}
	if b.State != "cancelled" {
		b.State = "done"
	}
}

// For an explicitly approved file change use its own execution proof.
// Native worker tools additionally require the bound mandate.
func (t Task) matchesWorker(a *session) bool {
	if a.WorkerAccess != "" {
		return t.Mandate != nil && t.Mandate.ID == a.WorkerAccess
	}
	if len(a.Changes) == 0 {
		return false
	}
	x := a.Changes[len(a.Changes)-1]
	return x.ExecutionID == t.ExecutionID && x.State == "verified" && x.Exit != nil && *x.Exit == 0
}
func (s *Service) pendingReview(a *session) (Batch, *Task) {
	b, err := batchFrom(s.db, a.BatchID)
	if err == nil {
		for i := range b.Tasks {
			t := &b.Tasks[i]
			if t.ID == a.TaskID && t.SessionID == a.ID && t.reviewing() && t.Attempt == b.attempt(*t) && b.permits(*t) && t.matchesWorker(a) {
				return b, t
			}
		}
	}
	return b, nil
}

// Run outside Service.mu. Only a previously reserved test may complete
// the matching attempt. No new worker, fabricated user message or Git retry.
func (s *Service) advanceReview(a *session) {
	b, t := s.pendingReview(a)
	if t == nil {
		return
	}
	v := t.Review
	if v.Pending == "git" {
		if b.State == "running" && a.State == "ready" && a.ExecutionID == "" {
			s.authorizedDelivery(a)
		}
		if !a.shipping() {
			note := "交付未启动，请核对授权范围与连接"
			if a.Notice != "" {
				note = a.Notice
			}
			s.endReview(a, GitReceipt{Stage: "stopped", Note: note})
			s.commit(a, nil)
		}
		return
	}
	if v.Pending != "test" {
		return
	}
	key := v.Attempts[len(v.Attempts)-1]
	f := WorkerFact{ExecutionID: t.ExecutionID, Tool: "repo_test", CallID: key, Check: v.Profile, Exit: -1}
	dir := a.Workspace
	allowed := b.State == "running" && a.validTree() && dir == t.Workspace && t.Lease != nil && t.Lease.State == "ready" && t.Lease.Key == a.TreeKey && t.Lease.Owner == t.ID
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		if allowed {
			_, _ = isolatedTest(context.Background(), dir, f.Check, &f)
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.closed || s.broken {
			return
		}
		b, t := s.pendingReview(a)
		if t == nil || t.ExecutionID != f.ExecutionID || t.Review.Pending != "test" || !slices.Contains(t.Review.Attempts, key) {
			return
		}
		v := t.Review
		v.Version++
		v.Pending = ""
		v.Validation = "failed"
		v.Note = fmt.Sprintf("自动补验 %s · 退出码 %d", f.Check, f.Exit)
		if f.Exit < 0 || f.Exit >= 125 {
			v.Validation = "unavailable"
			v.Note = "自动补验未完成，请核对本机 Docker 与项目镜像"
		}
		if f.Exit == 0 && f.Snapshot != "" && dir == a.Workspace && a.validTree() {
			v.Validation = "passed"
			t.State = "verified"
			t.ScopeCount = len(t.Sources)
			t.requestDelivery()
		}
		a.WorkerFacts = append(a.WorkerFacts, f)
		t.Evidence = append(t.Evidence, f)
		t.Summary = v.Note + "\n原执行报告：" + t.Summary
		a.put(Item{ID: uid(), Role: "result", ExecutionID: t.ExecutionID, Text: v.Note, State: "complete"})
		b.settle()
		a.reviewBatch = &b
		_ = s.commit(a, nil)
	}()
}
func (s *Service) endReview(a *session, r GitReceipt) {
	b, t := s.pendingReview(a)
	if t == nil || t.Review.Pending != "git" {
		return
	}
	v := t.Review
	v.Version++
	v.Pending = ""
	v.Delivery, v.Commit, v.Push, v.MR, v.Note = r.Stage, r.Commit, r.Push, r.MR, r.Note
	t.Summary = r.Note + "\n" + t.Summary
	b.settle()
	a.reviewBatch = &b
}
