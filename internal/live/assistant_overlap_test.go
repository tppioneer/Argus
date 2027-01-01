package live

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestAssistantIndependentWorktrees(t *testing.T) {
	s, p := libraryProject(t)
	delete(s.helpers, p.ID)
	git := func(args ...string) string {
		out, err := gitAt(p.Directory, args...)
		if err != nil {
			t.Fatal(err)
		}
		return out
	}
	git("init", "-b", "main")
	git("config", "user.name", "Argus")
	git("config", "user.email", "test@example.invalid")
	git("config", "core.autocrlf", "false")
	write := func(dir, expr string) {
		err := os.WriteFile(filepath.Join(dir, "catalog.go"), []byte("package catalog\nfunc Candidate() int {\n return "+expr+"\n}\n"), 0600)
		if err != nil {
			t.Fatal(err)
		}
	}
	write(p.Directory, "1")
	git("add", "catalog.go")
	git("commit", "-m", "Candidate priority")
	base := git("rev-parse", "HEAD")
	var targets []*session
	for i, label := range []string{"解释 Candidate 顺序", "优化 Candidate 检测"} {
		a := newSession()
		a.Session = Session{ID: uid(), ProjectID: p.ID, Directory: p.Directory, Title: label, State: "running", Thread: uid(), Turn: uid(), ExecutionID: uid(), Isolated: true}
		a.Installation.Agent = "codex"
		a.TaskBranch = "argus/" + a.ID
		if err := s.createTree(a, &Change{Commit: base}); err != nil {
			t.Fatal(err)
		}
		write(a.Workspace, []string{"2", "3"}[i])
		s.sessions[a.ID] = a
		s.order = append(s.order, a.ID)
		m := Item{ID: uid(), Role: "user", ExecutionID: a.ExecutionID, State: "complete", Turn: a.Turn, Text: label}
		a.put(m)
		if err := s.commit(a, &Command{Action: "new", ID: m.ID}); err != nil {
			t.Fatal(err)
		}
		targets = append(targets, a)
	}
	s.mu.Lock()
	s.helpers[p.ID] = &projectHelper{config: AssistantConfig{Enabled: true, ReadRepository: true, Mode: "assist", Revision: 1}}
	s.mu.Unlock()
	matches, e := s.ReviewWorkspaces(p.ID, 1)
	if e != nil || len(matches) != 1 || matches[0].Start != 3 || matches[0].Symbol != "Candidate" {
		t.Fatal(matches, e)
	}
	x := matches[0]
	if _, e = s.ActOnOverlap(CoordinationRequest{Project: p.ID, Revision: 1, ID: x.ID, Version: x.Version, Action: "later"}); e != nil {
		t.Fatal(e)
	}
	write(targets[0].Workspace, "1")
	matches, e = s.ReviewWorkspaces(p.ID, 1)
	if e != nil || len(matches) != 1 || matches[0].State != "resolved" {
		t.Fatal(matches, e)
	}
}

// Exercise the same Wails calls as the conversation page using a local Responses fixture.
func TestProjectAssistantCoordinateOriginalThread(t *testing.T) {
	s, id, _, _ := assistantFixture(t)
	defer Close(s)
	exe := os.Getenv("ARGUS_TEST_CODEX")
	for _, args := range [][]string{{"init", "-b", "main"}, {"config", "user.name", "Argus"}, {"config", "user.email", "argus@example.invalid"}, {"config", "core.autocrlf", "false"}} {
		if _, err := gitAt(s.directory, args...); err != nil {
			t.Fatal(err)
		}
	}
	write := func(dir, expr string) {
		if err := os.WriteFile(filepath.Join(dir, "selection.go"), []byte("package selection\nfunc ChooseInstallation() string {\n return \""+expr+"\"\n}\n"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	write(s.directory, "primary")
	if err := os.WriteFile(filepath.Join(s.directory, "selection.md"), []byte("ChooseInstallation 优先保留指定安装。"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := gitAt(s.directory, "add", "selection.go", "selection.md"); err != nil {
		t.Fatal(err)
	}
	if _, err := gitAt(s.directory, "commit", "-m", "CLI selection"); err != nil {
		t.Fatal(err)
	}
	const q = "ChooseInstallation 选择原因"
	cfg := AssistantConfig{Enabled: true, ReadRepository: true, Mode: "assist", Agent: "codex", Program: exe, Model: "gpt-5.4"}
	if _, err := s.SaveProjectWithAssistant(id, "", "订单系统", "orbit", cfg); err != nil {
		t.Fatal(err)
	}
	hits, err := s.QueryProjectEvidence(id, 1, q, true)
	if err != nil || len(hits.Sources) != 2 {
		t.Fatal(err, hits)
	}
	waitReady := func(sid string, n int) {
		t.Helper()
		for start := time.Now(); time.Since(start) < 25*time.Second; {
			s.mu.Lock()
			a := s.sessions[sid]
			done := a.State == "ready" && len(a.Items) >= n
			s.mu.Unlock()
			if done {
				return
			}
			time.Sleep(50 * time.Millisecond)
		}
		t.Fatal("等待原会话回执")
	}
	for i, expr := range []string{"source", "batch"} {
		c := Command{Action: "new", ID: uid(), Isolated: true, ProjectID: id, Directory: s.directory, Program: exe, Agent: cfg.Agent, Model: cfg.Model, Text: q}
		if i == 0 {
			c.AssistantRefs = &DraftEvidence{Revision: 1, Sources: hits.Sources}
			c.Text += "\n" + hits.Sources[0].location()
		}
		sid, e := s.Dispatch(c)
		if e != nil {
			t.Fatal(e)
		}
		waitReady(sid, 2)
		s.mu.Lock()
		dir := s.sessions[sid].Workspace
		s.mu.Unlock()
		write(dir, expr)
	}
	var overlap WorkspaceOverlap
	for start := time.Now(); time.Since(start) < 20*time.Second; {
		list, e := s.ReviewWorkspaces(id, 1)
		if e == nil && len(list) > 0 {
			overlap = list[0]
			break
		}
		time.Sleep(100 * time.Millisecond)
	}
	if overlap.ID == "" || overlap.Sides[0].Action != "send" {
		t.Fatal(overlap)
	}
	who := overlap.Sides[0].Session
	sid, e := s.ActOnOverlap(CoordinationRequest{Project: id, Revision: 1, Target: who, ID: overlap.ID, Version: overlap.Version, Text: "请核对原有选择规则。", Action: "send"})
	if e != nil || sid != who {
		t.Fatal(sid, e)
	}
	waitReady(sid, 4)
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.sessions[overlap.Sides[1].Session].Items) != 2 {
		t.Fatal("第二段会话消息数量不符")
	}
}
