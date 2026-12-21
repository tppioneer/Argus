package live

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"
)

type Integration struct {
	Commit, Note, At string
	Revision         int
	Titles, Results  []string
	Full             *CheckRun
	Passed           bool
}

func (s *Service) candidates(b Batch, ids []string) ([]Change, Integration, error) {
	r := Integration{Revision: b.Revision, At: time.Now().UTC().Format(time.RFC3339)}
	var changes []Change
	for _, t := range b.Tasks {
		if !slices.Contains(ids, t.ID) {
			continue
		}
		a := s.sessions[t.SessionID]
		if a == nil || t.ResultID == "" || t.pending() || t.Mode == "read" || (t.State != "scoped" && t.State != "verified") || a.ProjectID != b.ProjectID || a.BatchID != b.ID || a.TaskID != t.ID || a.Workspace == "" || a.Workspace != t.Workspace || a.TaskBranch != t.Branch || a.ExecutionID != "" || a.shipping() || len(a.Changes) == 0 {
			return nil, r, stale
		}
		x := a.Changes[len(a.Changes)-1]
		if x.ExecutionID != t.ExecutionID || x.Branch != t.Branch || x.State != "scoped" && x.State != "verified" || len(x.Args) != 1 || x.Args[0] != "--test" || x.Commit == "" {
			return nil, r, stale
		}
		for _, k := range t.Depends {
			if dep := b.Tasks[k-1]; dep.State == "scoped" && !slices.Contains(ids, dep.ID) {
				return nil, r, errors.New("请一并选中待集成的依赖任务")
			}
		}
		if len(changes) > 0 && (x.Commit != r.Commit || x.Program != changes[0].Program) {
			return nil, r, errors.New("请选择同一提交、同一 Node 环境的任务")
		}
		if head, e := gitAt(a.Workspace, "rev-parse", "HEAD"); e != nil || head != x.Commit {
			return nil, r, baselineChanged
		}
		root, _, e := s.checkSource(a, &x, x.After)
		if e != nil {
			return nil, r, e
		}
		root.Close()
		r.Commit = x.Commit
		r.Titles = append(r.Titles, t.Title)
		r.Results = append(r.Results, t.ResultID)
		changes = append(changes, x)
	}
	if len(changes) < 2 || len(changes) != len(ids) {
		return nil, r, stale
	}
	return changes, r, nil
}

// ControlBatch holds the mutex. Release it while running user-approved test code,
// then recheck the exact revision, task receipts and source bytes before publishing.
func (s *Service) integrate(b Batch, p Project, text string) (Batch, error) {
	var ids []string
	if json.Unmarshal([]byte(text), &ids) != nil || b.State == "paused" {
		return Batch{}, stale
	}
	changes, r, e := s.candidates(b, ids)
	if e != nil {
		return Batch{}, e
	}
	if s.integrating != nil {
		return Batch{}, errors.New("已有集成验证正在运行")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	s.integrating = cancel
	s.wg.Add(1)
	defer s.wg.Done()
	s.mu.Unlock()
	e = temporaryCheckout(p.Directory, r.Commit, func(dir string) error {
		if e := combine(dir, changes); e != nil {
			return e
		}
		run := nodeCheck(ctx, dir, changes[0].Program, "")
		r.Full = &run
		r.Passed = run.passed()
		for _, x := range changes {
			if x.Tests != nil && run.Passed < x.Tests.Baseline.Passed+len(x.Tests.Baseline.Failed) {
				r.Passed = false
			}
		}
		return nil
	})
	cancel()
	s.mu.Lock()
	s.integrating = nil
	if s.closed || s.broken {
		return Batch{}, unavailable
	}
	latest, err := batchFrom(s.db, b.ID)
	if err != nil || latest.Revision != b.Revision {
		return Batch{}, stale
	}
	if _, _, err = s.candidates(latest, ids); err != nil {
		return Batch{}, err
	}
	switch {
	case e != nil:
		r.Note = e.Error()
	case !r.Passed:
		r.Note = "集成全量未通过或用例不完整，未交付"
	default:
		r.Note = fmt.Sprintf("集成全量通过 %d 项 · 交付需另行确认", r.Full.Passed)
		for i := range b.Tasks {
			t := &b.Tasks[i]
			if t.State == "scoped" && slices.Contains(ids, t.ID) {
				t.State = "verified"
				t.Integrated = true
				t.Summary = "集成验证通过 · 单项全量仍有基线失败"
			}
		}
	}
	b.Integrations = append(b.Integrations, r)
	if e = s.saveBatch(&b); e != nil {
		return Batch{}, e
	}
	return b, nil
}

func combine(dir string, changes []Change) error {
	root, e := os.OpenRoot(dir)
	if e != nil {
		return e
	}
	defer root.Close()
	originals := map[string]string{}
	for _, x := range changes {
		current, mode, e := readSource(root, x.Path)
		if e != nil {
			return e
		}
		key := strings.ToLower(filepath.ToSlash(x.Path))
		base, ok := originals[key]
		if !ok {
			base = normalizeSource(current)
			originals[key] = base
		}
		if base != normalizeSource(x.Before) {
			return baselineChanged
		}
		merged := normalizeSource(x.After)
		if normalizeSource(current) != base {
			merged, e = mergeSource(dir, normalizeSource(current), base, merged)
			if e != nil {
				return fmt.Errorf("%s 合并冲突或合并工具不可用，请核对后再试。原分支未修改", x.Path)
			}
		}
		if strings.Contains(current, "\r\n") {
			merged = strings.ReplaceAll(merged, "\n", "\r\n")
		}
		tmp := ".argus-" + uid()
		if e = root.WriteFile(tmp, []byte(merged), mode); e != nil {
			return e
		}
		if e = root.Rename(tmp, x.Path); e != nil {
			return e
		}
	}
	return nil
}
func mergeSource(dir, ours, base, theirs string) (string, error) {
	tmp, e := os.MkdirTemp("", "argus-merge-")
	if e != nil {
		return "", e
	}
	defer os.RemoveAll(tmp)
	args := []string{"merge-file", "-p"}
	for i, v := range []string{ours, base, theirs} {
		f := filepath.Join(tmp, fmt.Sprint(i))
		if e = os.WriteFile(f, []byte(v), 0600); e != nil {
			return "", e
		}
		args = append(args, f)
	}
	return gitOutput(dir, args...)
}

func (s *Service) integratedChange(a *session, x Change) bool {
	if a.TaskID == "" || x.State != "scoped" {
		return false
	}
	b, e := batchFrom(s.db, a.BatchID)
	if e != nil {
		return false
	}
	for _, t := range b.Tasks {
		if t.ID == a.TaskID && t.SessionID == a.ID && t.Integrated && t.State == "verified" && t.ExecutionID == x.ExecutionID && !t.pending() {
			for _, r := range b.Integrations {
				if r.Passed && r.Commit == x.Commit && slices.Contains(r.Results, t.ResultID) {
					return true
				}
			}
		}
	}
	return false
}
