package live

import (
	"errors"
	"os"
	"path/filepath"
	"slices"
)

// The intent is durable before checkout. A prepared directory is published
// only after verifying the worktree and the still-current task ownership.
type TreeLease struct {
	Owner, State, Baseline, Path, Branch, Key string
}

func (s *Service) prepareTaskTree(b *Batch, index int, directory string) error {
	t := &b.Tasks[index]
	if b.Contract == 0 || t.Mode == "read" {
		return nil
	}
	if !b.permits(*t) {
		return stale
	}
	a := newSession()
	a.TaskID = t.ID
	a.TaskBranch = t.Branch
	a.Directory = directory
	a.Workspace = t.Workspace
	a.TreeKey = t.TreeKey
	target := filepath.Join(filepath.Dir(s.directory), "worktrees", t.ID)
	if a.Workspace != "" {
		if t.Lease == nil || t.Lease.State != "ready" || t.Lease.Owner != t.ID || t.Lease.Branch != t.Branch || t.Lease.Key != t.TreeKey || target != a.Workspace || !a.validTree() {
			return baselineChanged
		}
		return nil
	}
	ref := "HEAD"
	if b.Claim != "" {
		if !validBranch(b.Target) {
			return stale
		}
		ref = "refs/heads/" + b.Target
	}
	head, err := gitAt(directory, "rev-parse", "--verify", ref)
	if b.Claim != "" && b.Baseline != head {
		return baselineChanged
	}
	if err != nil || !objectID.MatchString(head) {
		return errors.New("需要有提交记录的 Git 仓库才能隔离修改。可继续只读分析")
	}
	if t.Mandate.Baseline != "" && t.Mandate.Baseline != head {
		return baselineChanged
	}
	if t.Grant != nil && t.Grant.Head != head {
		return baselineChanged
	}
	if t.Lease == nil {
		t.Lease = &TreeLease{Owner: t.ID, State: "preparing", Baseline: head, Path: target, Branch: t.Branch}
		s.mu.Lock()
		if s.closed || s.broken {
			s.mu.Unlock()
			return unavailable
		}
		if _, err = s.bind(b.ProjectID, directory); err == nil {
			reserved := *b
			err = s.saveBatch(&reserved)
			if err == nil {
				b.Revision = reserved.Revision
			}
		}
		s.mu.Unlock()
		if err != nil {
			return err
		}
	}
	lease := *t.Lease
	if lease.State != "preparing" || lease.Path != target || lease.Baseline != head || lease.Branch != t.Branch || lease.Owner != t.ID {
		return baselineChanged
	}
	if _, e := os.Lstat(target); !os.IsNotExist(e) {
		return errors.New("任务目录已存在，需先核对上次建树结果，未覆盖目录")
	}
	if err = s.createTreeFrom(a, &Change{Commit: head}, ref); err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return unavailable
	}
	// Other workers may have finished while git was running. Update only the
	// matching reservation, never overwrite their receipts or resume a pause.
	current, err := batchFrom(s.db, b.ID)
	if err != nil {
		return err
	}
	i := slices.IndexFunc(current.Tasks, func(v Task) bool { return v.ID == lease.Owner })
	if i < 0 {
		return stale
	}
	task := &current.Tasks[i]
	if task.Lease == nil || *task.Lease != lease || task.Mandate == nil || task.Mandate.ID != t.Mandate.ID {
		return stale
	}
	task.Workspace, task.TreeKey = a.Workspace, a.TreeKey
	task.Lease.State, task.Lease.Key = "ready", a.TreeKey
	if err = s.saveBatch(&current); err != nil {
		return err
	}
	if b.launch > 0 && (current.State != "running" || !current.eligible(*task)) {
		return stale
	}
	if t.SessionID != "" {
		live := s.sessions[t.SessionID]
		if live == nil || live.TaskID != t.ID || live.ExecutionID != "" || live.Archived || live.Cleaned {
			return stale
		}
		live.Workspace, live.TreeKey = a.Workspace, a.TreeKey
		if err = s.commit(live, nil); err != nil {
			return err
		}
	}
	current.launch = b.launch
	current.workerPreference = b.workerPreference
	*b = current
	return nil
}

func (s *Service) prepareTaskEdit(c Command) error {
	s.mu.Lock()
	a := s.sessions[c.Session]
	if a == nil || a.TaskID == "" {
		s.mu.Unlock()
		return nil
	}
	b, err := batchFrom(s.db, a.BatchID)
	dir, id := a.Directory, a.TaskID
	if err != nil || b.State == "paused" || a.Archived || a.Cleaned || a.ExecutionID != "" || a.State != "ready" {
		s.mu.Unlock()
		return stale
	}
	s.mu.Unlock()
	if b.Contract == 0 {
		return nil
	}
	for i, t := range b.Tasks {
		if t.ID == id && t.SessionID == c.Session && t.Mode != "read" && (t.State == "analyzed" || t.State == "verified" || t.State == "scoped") {
			return s.prepareTaskTree(&b, i, dir)
		}
	}
	return nil
}
