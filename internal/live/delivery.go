package live

import (
	"errors"
	"fmt"
	"io"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
)

type GitPlan struct {
	Method, Target string
	Sync           bool
}
type GitScope struct {
	Branches                                                        []string
	Session, Directory, Branch, Head, Origin, Remote, Token, Reason string
	Count, Owned                                                    int
	Verified                                                        bool
	Saved                                                           *GitPlan
	Last                                                            *GitReceipt
}
type GitReceipt struct {
	RecheckTarget                                                  string      `json:",omitempty"`
	RecheckBase                                                    string      `json:",omitempty"`
	Verification                                                   *WorkerFact `json:",omitempty"`
	Files                                                          string
	Plan                                                           GitPlan
	Execution, Branch, Head, Origin, Stage, Commit, Push, MR, Note string
}
type GitRequest struct {
	Session, Token string
	Plan           GitPlan
	SaveOnly       bool
}
type gitFile struct{ path, content string }

func fileSet(files []gitFile) string {
	var list [][2]string
	for _, f := range files {
		list = append(list, [2]string{f.path, digest([]byte(f.content))})
	}
	return digest(encode(list))
}

func remoteInfo(dir string) (string, string) {
	dest, e := gitAt(dir, "remote", "get-url", "--push", "--all", "origin")
	if e != nil || dest == "" || strings.ContainsAny(dest, "\r\n") {
		return "", ""
	}
	public := dest
	if u, e := url.Parse(dest); e == nil && u.Host != "" {
		u.User = nil
		u.RawQuery = ""
		u.Fragment = ""
		public = u.String()
	}
	return digest([]byte(dest)), public
}
func gitPrompt(branch string, p GitPlan) string {
	text := "预检当前分支 " + branch + " 的本会话改动。请只生成一行提交说明，按仓库规范描述实际变更。不要运行命令或宣称已经交付。宿主将按以下授权执行：\n"
	if p.Sync {
		text += "git fetch origin " + p.Target + "，将当前分支 rebase 到最新目标，冲突即停。\n"
	}
	text += "按归属提交本会话已验证的修改，未纳入的改动保留并在回执中说明。"
	switch p.Method {
	case "push":
		text += "\ngit push 到 origin/" + p.Target + "，禁止强推。"
	case "mr":
		text += "\ngit push 到 origin/" + branch + "，再用企业 git mr 创建到 " + p.Target + " 的 MR，禁止强推，等待人工合并。"
	}
	return text
}
func validPlan(branch string, p GitPlan) bool {
	switch p.Method {
	case "commit":
		return !p.Sync && p.Target == ""
	case "push", "mr":
		return validBranch(p.Target) && (p.Method != "mr" || p.Target != branch)
	}
	return false
}
func (a *session) shipping() bool {
	return a.Ship != nil && (a.Ship.Stage == "prompt" || a.Ship.Stage == "git")
}
func (s *Service) GitPreview(id string) (GitScope, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken || s.sessions[id] == nil {
		return GitScope{}, stale
	}
	row, _ := s.gitScope(s.sessions[id])
	if row.Token != "" {
		refs, _ := gitAt(row.Directory, "for-each-ref", "--count=100", "--format=%(refname)", "refs/heads", "refs/remotes/origin")
		for _, ref := range strings.Split(refs, "\n") {
			name := strings.TrimPrefix(strings.TrimPrefix(ref, "refs/heads/"), "refs/remotes/origin/")
			if name != "HEAD" && validBranch(name) && !slices.Contains(row.Branches, name) {
				row.Branches = append(row.Branches, name)
			}
		}
	}
	return row, nil
}
func (s *Service) gitScope(a *session) (GitScope, []gitFile) {
	dir := a.writeDir()
	row := GitScope{Session: a.ID, Directory: dir, Last: a.Ship, Branch: branch(dir)}
	if _, e := s.bind(a.ProjectID, a.Directory); e != nil || !a.validTree() || !validBranch(row.Branch) || a.Imported || a.Archived || a.Planner {
		row.Reason = "需要已登记项目的可用 Git 分支"
		return row, nil
	}
	row.Head, _ = gitAt(dir, "rev-parse", "HEAD")
	row.Origin, row.Remote = remoteInfo(dir)
	if a.SavedBranch == row.Branch && a.SavedOrigin == row.Origin {
		row.Saved = a.SubmitPlan
	}
	status, e := gitAt(dir, "status", "--porcelain=v1", "--untracked-files=all")
	if e != nil || row.Head == "" {
		row.Reason = "请检查 Git 仓库"
		return row, nil
	}
	if status != "" {
		row.Count = len(strings.Split(status, "\n"))
	}
	var files []gitFile
	paths := map[string]bool{}
	for i := len(a.Changes) - 1; i >= 0; i-- {
		x := a.Changes[i]
		path := filepath.ToSlash(x.Path)
		if x.After == "" || paths[path] || x.Branch != row.Branch {
			continue
		}
		paths[path] = true
		if (x.State != "verified" || x.Exit == nil || *x.Exit != 0) && !(x.Commit == row.Head && s.integratedChange(a, x)) {
			continue
		}
		row.Verified = true
		root, _, e := s.checkSource(a, &x, x.After)
		if e != nil {
			continue
		}
		root.Close()
		before, e := gitOutput(dir, "show", "HEAD:"+path)
		if e != nil || normalizeSource(before) != normalizeSource(x.Before) || normalizeSource(before) == normalizeSource(x.After) {
			continue
		}
		files = append(files, gitFile{path, x.After})
	}
	if len(a.WorkerFacts) > 0 && a.Workspace != "" {
		if owned, _ := workerFiles(dir, a.WorkerFacts); len(owned) > 0 {
			files = owned
			row.Verified = true
		}
	}
	row.Owned = len(files)
	if a.Ship != nil && (a.Ship.Stage == "unknown" || a.Ship.Stage == "reconcile") {
		row.Reason = "请先核对上次交付结果"
	}
	reuse := len(files) == 0 && canContinue(row)
	if (!reuse && (a.State != "ready" || a.link == nil && !a.canPropose())) || (reuse && a.State != "ready" && a.State != "offline") || a.shipping() || len(a.Queue) > 0 || a.ExecutionID != "" {
		row.Reason = "请在原会话连接就绪后操作"
	}
	if !reuse && a.LimitReason != "" {
		row.Reason = "额度不足，仅可保存配置"
	}
	if len(files) == 0 && !canContinue(row) {
		row.Reason = "没有可归属的已验证改动"
	}
	var taskScope any
	if a.TaskID != "" {
		b, e := batchFrom(s.db, a.BatchID)
		if e != nil {
			row.Reason = "请核对任务来源"
			return row, nil
		}
		for _, t := range b.Tasks {
			if t.ID == a.TaskID && t.SessionID == a.ID {
				taskScope = []any{t.ID, t.Sources, t.ScopeRevision, t.Mode, t.ResultID}
				break
			}
		}
		if taskScope == nil {
			row.Reason = "任务已转交，请返回原批次"
			return row, nil
		}
	}
	row.Token = digest(encode([]any{a.ID, a.seq, taskScope, row.Head, row.Origin, row.Branch, status, fileSet(files)}))
	return row, files
}
func normalizeSource(text string) string {
	return strings.ReplaceAll(text, "\r\n", "\n")
}
func canContinue(row GitScope) bool {
	p := row.Last
	return row.Count == 0 && p != nil && (p.Stage == "done" || p.Stage == "stopped") && p.Commit != "" && p.Commit == row.Head && p.Branch == row.Branch && p.Origin == row.Origin && p.MR == ""
}
func (s *Service) SubmitGit(req GitRequest) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	a := s.sessions[req.Session]
	if s.closed || s.broken || a == nil {
		return stale
	}
	return s.beginGit(a, req)
}
func (s *Service) beginGit(a *session, req GitRequest) error {
	row, files := s.gitScope(a)
	p := req.Plan
	if row.Token == "" || row.Token != req.Token || !validPlan(row.Branch, p) || a.shipping() {
		return stale
	}
	if a.TaskID != "" {
		b, e := batchFrom(s.db, a.BatchID)
		if e != nil {
			return e
		}
		i := slices.IndexFunc(b.Tasks, func(t Task) bool {
			return t.SessionID == a.ID && t.ID == a.TaskID && t.Branch == row.Branch && !t.pending() && t.ResultID != "" && t.Attempt != "" && t.State == "verified" && (t.Mode == "verify" || automatic(t.Mode))
		})
		if i >= 0 && b.Contract == 1 && automatic(b.Tasks[i].Mode) {
			t := b.Tasks[i]
			if t.Continuation != "" {
				return stale
			}
			if !b.permits(t) || b.State == "paused" || p.Method != t.Mode || p.Target != t.Mandate.Target || p.Sync != t.Mandate.SyncTarget || p.Method != "commit" && row.Origin != t.Mandate.Origin {
				return stale
			}
		}
		if i < 0 || req.SaveOnly {
			return stale
		}
	} else {
		if p.Method == "commit" {
			return stale
		}
		if req.SaveOnly {
			a.SubmitPlan = &p
			a.SavedBranch = row.Branch
			a.SavedOrigin = row.Origin
			return s.commit(a, nil)
		}
	}
	if row.Reason != "" {
		return errors.New(row.Reason)
	}
	if p.Method != "commit" && row.Origin == "" {
		return errors.New("请核对 origin 远端")
	}
	if p.Sync && row.Count != len(files) {
		return errors.New("同步需要独立的干净基线，已保留工作区")
	}
	r := GitReceipt{Files: fileSet(files), Plan: p, Execution: uid(), Branch: row.Branch, Head: row.Head, Origin: row.Origin, Stage: "prompt"}
	if len(a.WorkerFacts) > 0 && len(files) > 0 {
		owned, f := workerFiles(row.Directory, a.WorkerFacts)
		if len(owned) == 0 || fileSet(owned) != r.Files {
			return stale
		}
		r.Verification = &f
	}
	if len(files) == 0 {
		if !canContinue(row) || p.Method == "commit" || p.Sync {
			return stale
		}
		r.Files = row.Last.Files
		r.Commit = row.Last.Commit
		r.Push = row.Last.Push
		if r.Push != "" && (p.Method != "mr" || r.Push != r.Branch) {
			return errors.New("已完成推送，请检查分支回执")
		}
	}
	if a.TaskID == "" {
		a.SubmitPlan = &p
		a.SavedBranch = row.Branch
		a.SavedOrigin = row.Origin
	}
	if a.Ship != nil {
		a.Deliveries = append(a.Deliveries, *a.Ship)
	}
	a.Ship = &r
	if r.Commit != "" {
		return s.startGit(a, row, r, nil, "")
	}
	c := Command{ID: uid(), Session: a.ID, Action: "send", Text: gitPrompt(r.Branch, p)}
	if a.canPropose() {
		return s.continueProposal(a, c, c.ID, r.Execution, c.Text, c.Text)
	}
	call := a.start(Item{ID: c.ID, ExecutionID: r.Execution, Role: "user", Text: c.Text})
	if e := s.commit(a, &c); e != nil {
		return e
	}
	a.post(call)
	return nil
}

// Invoked after the execution outcome is durable, under Service.mu.
func (s *Service) finishPrompt(a *session, state string) {
	var message string
	for _, m := range a.Items {
		if m.Role == "assistant" && m.ExecutionID == a.Ship.Execution && m.State == "complete" {
			message = strings.TrimSpace(m.Text)
		}
	}
	if state != "completed" || message == "" || len(message) > 600 || strings.ContainsAny(message, "\r\n\x00") {
		s.finishDelivery(a, *a.Ship, "stopped", "未取得单行提交说明，未执行 Git")
		return
	}
	r := *a.Ship
	a.Ship = nil
	row, files := s.gitScope(a)
	a.Ship = &r
	if a.TaskID != "" {
		b, err := batchFrom(s.db, a.BatchID)
		if err != nil || b.State == "paused" || !slices.ContainsFunc(b.Tasks, func(t Task) bool {
			return t.ID == a.TaskID && t.SessionID == a.ID && t.State == "verified" && !t.pending() && b.permits(t)
		}) {
			s.finishDelivery(a, r, "stopped", "当前任务已暂停或范围变化")
			return
		}
	}
	if fileSet(files) != r.Files || row.Branch != r.Branch || row.Head != r.Head || row.Origin != r.Origin || len(files) == 0 && r.Commit == "" || r.Plan.Sync && row.Count != len(files) {
		s.finishDelivery(a, r, "stopped", "仓库或改动已变化，请重新核对")
		return
	}
	_ = s.startGit(a, row, r, files, message)
}
func (s *Service) startGit(a *session, row GitScope, r GitReceipt, files []gitFile, message string) error {
	r.Stage = "git"
	a.Ship = &r
	a.State = "delivering"
	if err := s.commit(a, nil); err != nil {
		return err
	}
	s.wg.Add(1)
	go func(dir string, r GitReceipt) {
		defer s.wg.Done()
		save := func(v GitReceipt) bool {
			s.mu.Lock()
			defer s.mu.Unlock()
			if s.closed || s.broken {
				return false
			}
			a.Ship = &v
			return s.commit(a, nil) == nil
		}
		allowed := func() bool {
			s.mu.Lock()
			defer s.mu.Unlock()
			if s.closed || s.broken {
				return false
			}
			if a.TaskID == "" {
				return true
			}
			b, err := batchFrom(s.db, a.BatchID)
			return err == nil && b.State != "paused" && s.claimValid(b)
		}
		stage, note := deliverGitChecked(dir, &r, message, files, save, allowed)
		if row.Count > len(files) {
			note += " · 其他改动保留在工作区"
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		if !s.closed && !s.broken {
			s.finishDelivery(a, r, stage, note)
		}
	}(row.Directory, r)
	return nil
}
func (s *Service) finishDelivery(a *session, r GitReceipt, stage, note string) {
	r.Stage = stage
	r.Note = note
	a.Ship = &r
	s.endReview(a, r)
	if a.State == "delivering" {
		if a.link == nil && !a.canPropose() {
			a.State = "offline"
		} else {
			a.State = "ready"
		}
	}
	a.put(Item{ID: uid(), Role: "result", ExecutionID: r.Execution, Text: fmt.Sprintf("%s · %s %s %s", note, r.Commit, r.Push, r.MR), State: "complete"})
	s.commit(a, nil)
}

var mrLink = regexp.MustCompile(`https?://[^\s<>"]+|![0-9]+`)

func deliverGit(dir string, r *GitReceipt, message string, files []gitFile, save func(GitReceipt) bool) (string, string) {
	return deliverGitChecked(dir, r, message, files, save, func() bool { return true })
}
func deliverGitChecked(dir string, r *GitReceipt, message string, files []gitFile, save func(GitReceipt) bool, allowed func() bool) (string, string) {
	git := func(args ...string) (string, error) { return gitAt(dir, args...) }
	current := func() bool {
		origin, _ := remoteInfo(dir)
		return branch(dir) == r.Branch && origin == r.Origin && allowed()
	}
	head := func() string { v, _ := git("rev-parse", "HEAD"); return v }
	if !current() || head() != r.Head {
		return "stopped", "仓库发生变化"
	}
	if r.Commit != "" {
		status, e := git("status", "--porcelain=v1", "--untracked-files=all")
		if e != nil || status != "" || r.Commit != r.Head {
			return "stopped", "工作区已变化，请重新核对"
		}
	}
	if r.Commit == "" {
		if len(files) == 0 {
			return "stopped", "未找到当前会话的改动"
		}
		if r.Plan.Sync {
			if _, e := git("fetch", "origin", r.Plan.Target); e != nil {
				return "stopped", "fetch 未完成"
			}
			tip, e := git("rev-parse", "FETCH_HEAD")
			if e != nil {
				return "stopped", "目标分支不可用"
			}
			if !current() || head() != r.Head {
				return "stopped", "同步基线已变化"
			}
			if _, e = git("rebase", "--autostash", tip); e != nil {
				return "stopped", "rebase 未完成，请检查冲突"
			}
		}
		if !current() {
			return "stopped", "分支已变化"
		}
		if f := r.Verification; f != nil {
			if r.Plan.Sync {
				if !verifyDelivery(dir, f) {
					return "stopped", "同步后的项目未通过复测"
				}
			} else if hash, err := projectTar(dir, io.Discard); err != nil || hash != f.Snapshot {
				return "stopped", "验证后的项目已变化"
			}
		}
		parent := head()
		args := []string{"commit", "--only", "-m", message, "--"}
		for _, f := range files {
			data, e := os.ReadFile(filepath.Join(dir, f.path))
			if r.Verification != nil && os.IsNotExist(e) && f.content == "" {
				if _, err := git("ls-files", "--error-unmatch", "--", f.path); err != nil {
					return "stopped", "未能确认原文件"
				}
			} else if e != nil || string(data) != f.content {
				return "stopped", "内容已变化，请重新验证"
			}
			if r.Verification != nil && e == nil {
				if _, err := git("ls-files", "--error-unmatch", "--", f.path); err != nil {
					if _, err = git("add", "--intent-to-add", "--", f.path); err != nil {
						return "stopped", "无法登记新文件"
					}
				}
			}
			args = append(args, f.path)
		}
		if _, e := git(args...); e != nil {
			return "stopped", "未取得提交，请核对 Git 配置和预检结果"
		}
		r.Commit = head()
		if r.Verification != nil && !confirmedWorkerTree(dir, parent, r, files) {
			return "reconcile", "提交内容需重新核实，未推送"
		}
		if r.Commit == "" || !save(*r) {
			return "unknown", "请核对本地提交"
		}
	}
	if r.Plan.Method == "commit" {
		return "done", "已提交"
	}
	target := r.Plan.Target
	if r.Plan.Method == "mr" {
		target = r.Branch
	}
	if !current() || head() != r.Commit {
		return "stopped", "提交后分支已变化"
	}
	if r.Push == "" {
		ref := "refs/heads/" + target
		if r.RecheckTarget != "" {
			expected, err := remoteHead(dir, r.Branch)
			base, be := remoteHead(dir, r.RecheckTarget)
			if err != nil || be != nil || expected != r.Head || base != r.RecheckBase || !allowed() {
				return "stopped", "分支或授权已变化 · 未推送"
			}
		}
		_, e := git("push", "origin", r.Commit+":"+ref)
		actual, check := git("ls-remote", "--heads", "origin", ref)
		if check != nil {
			return "unknown", "推送状态待核对"
		}
		if !strings.HasPrefix(actual, r.Commit+"\t") {
			if e != nil {
				return "stopped", "未推送，保留本地提交"
			}
			return "unknown", "远端状态待核对"
		}
		r.Push = target
		if !save(*r) {
			return "unknown", "请核对远端提交"
		}
	}
	if r.Plan.Method == "push" {
		return "done", "已推送至 origin/" + target
	}
	if !current() || head() != r.Commit {
		return "stopped", "请核对来源分支"
	}
	if actual, err := git("ls-remote", "--heads", "origin", "refs/heads/"+r.Branch); err != nil || !strings.HasPrefix(actual, r.Commit+"\t") {
		return "unknown", "远端来源分支待核对"
	}
	out, e := git("mr", r.Plan.Target)
	if e != nil {
		return "unknown", "已推送，企业 git mr 状态待核对"
	}
	r.MR = mrLink.FindString(out)
	if r.MR == "" {
		return "unknown", "已推送，未识别 MR 标识，请核对"
	}
	return "done", "MR 已创建，等待人工合并"
}

func (s *Service) authorizedDelivery(a *session) {
	b, e := batchFrom(s.db, a.BatchID)
	if e != nil || !s.claimValid(b) || b.State == "paused" || !automatic(b.Mode) || b.Authorization == "" || b.Baseline == "" {
		return
	}
	for _, t := range b.Tasks {
		if !b.permits(t) || !t.satisfied() || t.Integrated || t.SessionID != a.ID || t.pending() || t.Mode != b.Mode || t.State != "verified" || t.Branch != a.TaskBranch {
			continue
		}
		row, _ := s.gitScope(a)
		plan := GitPlan{Method: b.Mode, Target: b.Target, Sync: b.SyncTarget}
		if b.Mode == "push" {
			plan.Target = t.Branch
		}
		if b.Mode != "commit" && row.Origin != b.Origin || row.Head != b.Baseline || row.Branch != t.Branch || row.Reason != "" || row.Owned == 0 {
			a.Notice = "验证已完成，请在批次中重新核对交付范围"
			s.commit(a, nil)
			return
		}
		if err := s.beginGit(a, GitRequest{Session: a.ID, Token: row.Token, Plan: plan}); err != nil {
			a.Notice = err.Error()
			s.commit(a, nil)
		}
		return
	}
}

func (s *Service) GitPrompt(branch string, p GitPlan) (string, error) {
	if !validBranch(branch) || !validPlan(branch, p) {
		return "", errors.New("请核对源分支和目标分支")
	}
	return gitPrompt(branch, p), nil
}
func remoteHead(dir, branch string) (string, error) {
	ref := "refs/heads/" + branch
	raw, err := gitAt(dir, "ls-remote", "--heads", "origin", ref)
	sha, name, ok := strings.Cut(raw, "\t")
	if err != nil || !ok || name != ref || !objectID.MatchString(sha) {
		return "", stale
	}
	return sha, nil
}
