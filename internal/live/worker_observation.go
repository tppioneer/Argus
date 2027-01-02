package live

import (
	"net/url"
	"regexp"
	"slices"
	"strings"
)

// An exit code is evidence about one invocation only. Never reconstruct or
// execute a command from an assistant message.
var verificationCommand = regexp.MustCompile(`^(go test|npm (run )?test|pnpm (run )?test|yarn test|cargo test|pytest|python[3]? -m (pytest|unittest)|node --test|dotnet test|mvn test|gradlew test)( |$)`)

func (a *session) recordCommand(n nativeItem) {
	cmd := strings.TrimSpace(n.Command)
	for _, prefix := range []string{"/bin/bash -lc ", "/bin/sh -c ", "/bin/zsh -lc ", "powershell.exe -Command ", "pwsh.exe -Command "} {
		if tail, ok := strings.CutPrefix(cmd, prefix); ok {
			cmd = strings.Trim(tail, "'\"")
			break
		}
	}
	cmd = strings.TrimPrefix(cmd, "PYTHONDONTWRITEBYTECODE=1 ")
	if *n.ExitCode == 0 && !strings.ContainsAny(cmd, ";|\r\n") {
		cmd, _, _ = strings.Cut(cmd, " && ")
	}
	if !verificationCommand.MatchString(cmd) || strings.ContainsAny(cmd, "|&;<>\r\n$\x60") {
		return
	}
	for _, f := range a.WorkerFacts {
		if f.CallID == n.ID && f.ExecutionID == a.ExecutionID {
			return
		}
	}
	a.WorkerFacts = append(a.WorkerFacts, WorkerFact{Tool: "native_check", ExecutionID: a.ExecutionID, CallID: n.ID, Check: verificationCommand.FindString(cmd), Exit: *n.ExitCode})
}
func (a *session) assessWorker(t *Task, body string) (string, string) {
	if a.WorkerAccess == "" || !a.WorkerWrite {
		return assessAnalysis(body)
	}
	text := []rune(strings.TrimSpace(body))
	return reviewState, string(text[:min(4000, len(text))])
}
func (t *Task) reviewExecution(a *session) {
	if t.Mandate == nil || !t.matchesWorker(a) || !a.WorkerWrite {
		return
	}
	v := &WorkerReview{Version: 1, Native: true, Result: t.ResultID, Validation: "reported", Delivery: "none", Pending: "observe", EvidenceSource: "执行者报告"}
	v.MCP = "MCP 跟随原生配置"
	if a.WorkerPolicy.MCP == "off" {
		v.MCP = "外部 MCP 已关闭"
	} else if a.WorkerPolicy.MCP == "selected" {
		v.MCP = "MCP 限定工具"
	}
	v.Effective = "权限未回报"
	if x := a.Access; x != nil {
		if x.Native != "" {
			v.Effective = x.Native
		} else if x.Sandbox != "" {
			v.Effective = x.Sandbox + " / " + x.Approval
		}
	}
	if t.Review != nil {
		v.Version += t.Review.Version
	}
	if t.Mode == "mr" {
		for _, link := range mrLink.FindAllString(t.Summary, 10) {
			u, e := url.Parse(strings.TrimRight(link, "。.,)）]"))
			if e == nil && u.Host != "" && u.User == nil && u.RawQuery == "" {
				v.ReportedMR = u.String()
				break
			}
		}
	}
	for _, f := range a.WorkerFacts {
		if f.ExecutionID != t.ExecutionID {
			continue
		}
		t.Evidence = append(t.Evidence, f)
		if f.Tool == "native_edit" {
			v.Validation = "reported"
			v.Profile = ""
			v.EvidenceSource = "执行者报告"
		}
		if f.Tool == "native_check" {
			v.Profile = f.Check
			v.Validation = "failed"
			if f.Exit == 0 {
				v.Validation = "passed"
			}
			v.EvidenceSource = "原生验证命令"
		}
	}
	t.Review = v
}
func observeGit(t Task) (WorkerReview, []WorkerFact) {
	v := *t.Review
	v.Pending = ""
	v.Version++
	v.Note = "尚未核实工作区改动"
	if automatic(t.Mode) {
		v.Delivery = "unknown"
	}
	dir := t.Workspace
	if t.Lease == nil || t.Lease.Key != identity(dir) || t.Lease.Owner != t.ID || branch(dir) != t.Branch {
		return v, nil
	}
	head, e := gitAt(dir, "rev-parse", "HEAD")
	if e != nil || !objectID.MatchString(head) || !objectID.MatchString(t.Lease.Baseline) {
		return v, nil
	}
	diff, e := gitAt(dir, "diff", "--no-ext-diff", "--name-only", t.Lease.Baseline, "--")
	if e != nil {
		return v, nil
	}
	extra, e := gitAt(dir, "ls-files", "--others", "--exclude-standard")
	if e != nil {
		return v, nil
	}
	var facts []WorkerFact
	for _, path := range strings.Split(strings.TrimSpace(diff+"\n"+extra), "\n") {
		if path == "" {
			continue
		}
		v.Edited = true
		if len(facts) < 200 && projectSource(path) {
			facts = append(facts, WorkerFact{Tool: "native_change", ExecutionID: t.ExecutionID, Path: path})
		}
	}
	if !v.Edited {
		return v, facts
	}
	v.EvidenceSource += " · Git 差异"
	v.Note = "已核对独立工作树改动，验证以执行者报告为准"
	if v.Validation == "passed" {
		v.Note = "已核对工作树改动，原生验证命令退出码 0"
	}
	if v.Validation == "failed" {
		v.Note = "已核对工作树改动，原生验证命令未通过"
	}
	if !automatic(t.Mode) {
		return v, facts
	}
	v.Note = "交付待核对，未重复发送"
	status, e := gitAt(dir, "status", "--porcelain")
	if e != nil || status != "" || head == t.Lease.Baseline {
		return v, facts
	}
	if _, e = gitAt(dir, "merge-base", "--is-ancestor", t.Lease.Baseline, head); e != nil {
		return v, facts
	}
	v.Commit = head
	if t.Mode == "commit" {
		v.Delivery = "done"
		v.Note = "已核实本地提交"
		return v, facts
	}
	origin, _ := remoteInfo(dir)
	if origin == "" || origin != t.Mandate.Origin {
		return v, facts
	}
	fetch, e := gitAt(dir, "remote", "get-url", "origin")
	if e != nil || digest([]byte(fetch)) != origin {
		return v, facts
	}
	remote, e := remoteHead(dir, t.Branch)
	if e != nil || remote != head {
		return v, facts
	}
	v.Push = head
	v.EvidenceSource += " · 远端分支"
	if t.Mode == "push" {
		v.Delivery = "done"
		v.Note = "已核实远端分支与提交"
	} else {
		v.Delivery = "checking"
		v.Note = "已核实推送，MR 待平台确认"
	}
	return v, facts
}

// Never perform a remote read under Service.mu. The pending receipt is
// durable before I/O. Only its original execution may publish the observation.
func (s *Service) observeWorker(a *session) {
	if a.observing {
		return
	}
	b, err := batchFrom(s.db, a.BatchID)
	if err != nil {
		return
	}
	i := slices.IndexFunc(b.Tasks, func(t Task) bool {
		return t.ID == a.TaskID && t.SessionID == a.ID && t.reviewing() && t.Review.Pending == "observe" && b.permits(t) && t.matchesWorker(a)
	})
	if i < 0 {
		return
	}
	t := b.Tasks[i]
	a.observing = true
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		v, facts := observeGit(t)
		s.mu.Lock()
		defer s.mu.Unlock()
		a.observing = false
		if s.closed || s.broken {
			return
		}
		b, e := batchFrom(s.db, a.BatchID)
		if e != nil || i >= len(b.Tasks) {
			return
		}
		cur := &b.Tasks[i]
		if cur.ID != t.ID || cur.SessionID != a.ID || cur.Attempt != t.Attempt || cur.ResultID != t.ResultID || cur.ExecutionID != t.ExecutionID || !cur.reviewing() || !b.permits(*cur) || !cur.matchesWorker(a) {
			return
		}
		if !a.validTree() {
			v = WorkerReview{Native: true, Result: t.ResultID, Validation: "unconfirmed", Delivery: "unknown", Note: "工作区已变更，请核对原执行"}
			facts = nil
		}
		cur.Review = &v
		cur.Evidence = append(cur.Evidence, facts...)
		if v.Edited && v.Validation == "passed" {
			cur.State = "verified"
			cur.ScopeCount = len(cur.Sources)
		}
		cur.Summary = v.Note + "\n" + cur.Summary
		b.settle()
		a.reviewBatch = &b
		a.WorkerReview = &v
		_ = s.commit(a, nil)
	}()
}
