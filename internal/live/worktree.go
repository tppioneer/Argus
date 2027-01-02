package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

func gitAt(dir string, args ...string) (string, error) {
	v, e := gitOutput(dir, args...)
	return strings.TrimSpace(v), e
}
func gitOutput(dir string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, "git", append([]string{"--literal-pathspecs", "-c", "core.quotePath=false", "-C", dir}, args...)...)
	prepare(cmd)
	cmd.WaitDelay = 2 * time.Second
	for _, v := range os.Environ() {
		if !strings.HasPrefix(strings.ToUpper(v), "GIT_") {
			cmd.Env = append(cmd.Env, v)
		}
	}
	cmd.Env = append(cmd.Env, "GIT_TERMINAL_PROMPT=0", "GCM_INTERACTIVE=Never", "GIT_SSH_COMMAND=ssh -o BatchMode=yes")
	out, e := cmd.Output()
	if e != nil {
		return "", errors.New("Git " + args[0] + " 未完成，请核对本地仓库与分支")
	}
	return string(out), nil
}

func (s *Service) requestTree(a *session, info agent.Installation, batch *Batch, source *session, refs ...ToolReference) error {
	if batch != nil || source != nil || !info.Features.Worktree {
		return errors.New("当前会话不支持独立工作区，请重新选择 Agent 或关闭 worktree")
	}
	if branch(a.Directory) == "" {
		return errors.New("请为独立会话选择已检出分支的 Git 项目")
	}
	head, err := gitAt(a.Directory, "rev-parse", "--verify", "HEAD")
	if err != nil {
		return errors.New("无法确认工作树基线，请检查 Git 安装和项目的首次提交")
	}
	a.Isolated = true
	a.TaskBranch = "argus/" + a.ID
	if err = s.createTree(a, &Change{Commit: head}); err != nil {
		return errors.New("无法创建或核验独立工作树，消息未发送。请检查 Git、分支名和工作树目录")
	}
	if err := a.bindCheckout(refs); err != nil {
		// Only an unused, clean checkout created by this call can be removed.
		if a.validTree() {
			gitAt(a.Directory, "worktree", "remove", "--", a.Workspace)
		}
		return err
	}
	return nil
}

// A legacy thread with only a planned branch is still bound to the original cwd.
func (a *session) checkIsolation() error {
	if !a.Isolated {
		return nil
	}
	if a.Workspace == "" {
		return errors.New("旧版会话未创建独立工作树，请新建 worktree 会话。原历史已保留")
	}
	if !a.validTree() {
		return errors.New("独立工作树或分支已变化，请核对目录并恢复原分支后重试")
	}
	return nil
}

func (a *session) proposedChange(path, execution, command string) (Change, error) {
	return loadChange(a.writeDir(), path, execution, command)
}

func (a *session) writeDir() string {
	if a.MaterialAnalysis && a.MaterialRoot != "" {
		return a.MaterialRoot
	}
	if a.Workspace != "" {
		return a.Workspace
	}
	return a.Directory
}
func (a *session) validTree() bool {
	if a.Workspace == "" {
		return !a.Isolated
	}
	if a.TreeKey == "" || identity(a.Workspace) != a.TreeKey {
		return false
	}
	// Check the checkout, branch and common repository in one Git invocation.
	meta, e := gitAt(a.Workspace, "rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir", "--symbolic-full-name", "HEAD")
	fields := strings.Split(strings.ReplaceAll(meta, "\r\n", "\n"), "\n")
	if e != nil || len(fields) != 3 || !samePath(fields[0], a.Workspace) || fields[2] != "refs/heads/"+a.TaskBranch {
		return false
	}
	common := fields[1]
	orig, err := gitAt(a.Directory, "rev-parse", "--path-format=absolute", "--git-common-dir")
	return err == nil && samePath(orig, common)
}
func (a *session) treeOwner() string {
	if a.TaskID != "" {
		return a.TaskID
	}
	if a.Isolated {
		return a.ID
	}
	return ""
}
func (s *Service) createTree(a *session, x *Change) error { return s.createTreeFrom(a, x, "HEAD") }
func (s *Service) createTreeFrom(a *session, x *Change, ref string) error {
	if a.treeOwner() == "" || a.Workspace != "" {
		return nil
	}
	head, e := gitAt(a.Directory, "rev-parse", "--verify", ref)
	if e != nil || x.Commit != head || !validBranch(a.TaskBranch) {
		return baselineChanged
	}
	dir := filepath.Join(filepath.Dir(s.directory), "worktrees")
	if os.MkdirAll(dir, 0700) != nil || identity(dir) == "" {
		return baselineChanged
	}
	target := filepath.Join(dir, a.treeOwner())
	if _, e = os.Lstat(target); !os.IsNotExist(e) {
		return baselineChanged
	}
	if _, e = gitAt(a.Directory, "worktree", "add", "-b", a.TaskBranch, target, head); e != nil {
		return e
	}
	a.Workspace = target
	if a.Isolated && a.TaskID == "" {
		a.TreeBase = head
	}
	a.TreeKey = identity(target)
	x.Branch = a.TaskBranch
	if !a.validTree() {
		return baselineChanged
	}
	return nil
}
func (s *Service) editTask(a *session, x *Change) (*Batch, error) {
	b, e := batchFrom(s.db, a.BatchID)
	if e != nil || b.State == "paused" || !a.validTree() {
		return nil, stale
	}
	for i := range b.Tasks {
		t := &b.Tasks[i]
		if t.ID != a.TaskID || t.SessionID != a.ID || t.State != "analyzed" && t.State != "verified" && t.State != "scoped" {
			continue
		}
		if t.Mode == "read" {
			return nil, errors.New("请先在任务详情中允许本项修改与测试")
		}
		for _, k := range t.Depends {
			if b.Tasks[k-1].State != "verified" && b.Tasks[k-1].State != "scoped" {
				return nil, errors.New("请等待依赖任务验证通过")
			}
		}
		head, err := gitAt(a.writeDir(), "rev-parse", "HEAD")
		if err != nil {
			return nil, err
		}
		if grant := t.Grant; grant != nil {
			if grant.TaskID != t.ID || grant.SessionID != a.ID || grant.ExecutionID != t.ExecutionID || grant.ResultID != t.ResultID || grant.Agent != a.Installation.Agent || grant.Branch != a.TaskBranch || grant.File != x.Path || grant.Base != x.Base || grant.Head != head {
				return nil, baselineChanged
			}
		}
		if t.pending() {
			return nil, errors.New("新增要求待核对，请从任务详情发起补充分析")
		}
		t.Integrated = false
		t.ScopeCount = len(t.Sources)
		t.ScopeRevision = b.Revision + 1
		x.Commit = head
		x.Requirements = append([]string(nil), t.Checks...)
		if t.ResultID != "" {
			t.Results = append(t.Results, t.ResultID)
		}
		t.ExecutionID = x.ExecutionID
		t.State = "running"
		t.ResultID = ""
		b.State = "running"
		return &b, nil
	}
	return nil, stale
}

var issueNumber = regexp.MustCompile(`[0-9]{4,}|#[0-9]{1,3}\b`)

func (b *Batch) references(t Task, text string) bool {
	for _, n := range t.Sources {
		for _, k := range issueNumber.FindAllString(b.Sources[n-1], -1) {
			for _, id := range issueNumber.FindAllString(text, -1) {
				if id == k {
					return true
				}
			}
		}
	}
	return false
}
func (b *Batch) amend(c BatchAction) error {
	for i := range b.Tasks {
		t := &b.Tasks[i]
		if t.ID != c.TaskID {
			continue
		}
		switch c.Action {
		case "link":
			if !b.references(*t, c.Text) || len(b.Sources) >= 100 || len(c.Text) > 32000 || strings.Contains(c.Text, "\n") {
				return errors.New("请单行填写补充说明，包含所选原单号")
			}
			b.Sources = append(b.Sources, c.Text)
			t.Sources = append(t.Sources, len(b.Sources))
			t.Checks = append(t.Checks, "同范围补充 · "+c.Text)
			b.Notice = "已关联原任务。保留当前执行，未扩大授权。"
			if t.pending() {
				b.Notice = "新增验收点待核对。原验证与交付仅覆盖原范围。"
			}
		case "supplement":
			offset := max(t.ScopeCount, t.ReviewedUntil)
			if !t.pending() || offset >= len(t.Sources) {
				return stale
			}
			id := uid()
			worker, path := b.executor(*t)
			follow := Task{Agent: worker, Program: path, ID: id, RelatedTask: t.ID, Title: "补充分析 · " + t.Title, Reason: "用户单独确认，仅分析新增要求", Mode: "read", State: "ready", Sources: append([]int(nil), t.Sources[offset:]...), Checks: append([]string(nil), t.Checks[offset:]...), Branch: "fix/argus-" + strings.ToLower(id[:12])}
			t.ReviewedUntil = len(t.Sources)
			b.Tasks = append(b.Tasks, follow)
			if b.State == "done" {
				b.State = "running"
			}
			b.Notice = "已单独安排只读分析，原修改与交付范围保持不变。"
		case "verify":
			worker, _ := b.executor(*t)
			if onlyAnalysis(worker) || t.Mode != "read" || t.State != "analyzed" {
				return stale
			}
			t.Mode = "verify"
			b.grantTask(t, []string{t.ID}, "verify", uid())
		case "retry":
			if t.State != "interrupted" {
				return stale
			}
			t.Stage = ""
			t.Summary = ""
			t.Previous = append(t.Previous, t.SessionID)
			t.Results = append(t.Results, t.ResultID)
			t.State = "ready"
			t.SessionID = ""
			t.ExecutionID = ""
			t.ResultID = ""
			t.Requeued = b.Revision + 1
			if b.State == "done" {
				b.State = "running"
			}
			b.Notice = "已回到队尾，将在原工作区继续"
		default:
			return stale
		}
		return nil
	}
	return stale
}
