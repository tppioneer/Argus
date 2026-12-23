package live

import (
	"os"
	"path/filepath"
	"testing"
)

func TestBranchDelivery(t *testing.T) {
	dir := t.TempDir()
	repo := filepath.Join(dir, "orbit")
	if e := os.Mkdir(repo, 0700); e != nil {
		t.Fatal(e)
	}
	git := func(args ...string) string {
		v, e := gitAt(repo, args...)
		if e != nil {
			t.Fatal(args, e)
		}
		return v
	}
	git("init", "-b", "fix/orbit-1051")
	git("config", "user.email", "argus@example.invalid")
	git("config", "user.name", "Argus")
	git("config", "core.autocrlf", "false")
	origin := filepath.Join(dir, "origin.git")
	git("init", "--bare", origin)
	git("remote", "add", "origin", origin)
	path := filepath.Join(repo, "task.js")
	if e := os.WriteFile(path, []byte("export default 1\n"), 0600); e != nil {
		t.Fatal(e)
	}
	git("add", "task.js")
	git("commit", "-m", "baseline")
	git("push", "origin", "HEAD:refs/heads/develop")
	content := "export default 2\n"
	if e := os.WriteFile(path, []byte(content), 0600); e != nil {
		t.Fatal(e)
	}
	target, _ := remoteInfo(repo)
	r := GitReceipt{Branch: "fix/orbit-1051", Head: git("rev-parse", "HEAD"), Origin: target, Plan: GitPlan{Method: "commit"}}
	save := func(v GitReceipt) bool { return v.Commit != "" }
	stage, note := deliverGit(repo, &r, "fix upload", []gitFile{{"task.js", content}}, save)
	if stage != "done" || r.Commit == "" {
		t.Fatal(note)
	}
	commit := r.Commit
	r.Head = commit
	r.Plan = GitPlan{Method: "mr", Target: "develop"}
	// Local contract fixture for the company-specific subcommand. No service call.
	git("config", "alias.mr", "!echo https://example.invalid/merge_requests/1051")
	s, e := open(dir, nil)
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	project, e := s.register(repo)
	if e != nil {
		t.Fatal(e)
	}
	a := newSession()
	a.ID = uid()
	a.ProjectID = project.ID
	a.Directory = repo
	a.State = "offline"
	a.TaskID = uid()
	a.BatchID = uid()
	a.TaskBranch = r.Branch
	b := Batch{ID: a.BatchID, BotID: uid(), ProjectID: project.ID, State: "done", Tasks: []Task{{ID: a.TaskID, SessionID: a.ID, State: "verified", Mode: "verify", Branch: r.Branch}}}
	b.Authorization = uid()
	b.Tasks[0].ResultID = uid()
	b.Tasks[0].ExecutionID = uid()
	b.Tasks[0].Attempt = b.attempt(b.Tasks[0])
	if _, e = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,'{}')", b.BotID, project.ID); e != nil {
		t.Fatal(e)
	}
	if e = s.saveBatch(&b); e != nil {
		t.Fatal(e)
	}
	r.Stage = "done"
	r.Plan = GitPlan{Method: "commit"}
	a.Ship = &r
	s.sessions[a.ID] = a
	s.order = []string{a.ID}
	if e = s.commit(a, nil); e != nil {
		t.Fatal(e)
	}
	for _, p := range []GitPlan{{Method: "push", Target: r.Branch}, {Method: "mr", Target: "develop"}} {
		scope, e := s.GitPreview(a.ID)
		if e != nil {
			t.Fatal(e)
		}
		if e = s.SubmitGit(GitRequest{Session: a.ID, Plan: p, Token: scope.Token}); e != nil {
			t.Fatal(e, scope)
		}
		s.wg.Wait()
		if a.Ship.Stage != "done" {
			t.Fatal(a.Ship)
		}
	}
	if len(a.Items) != 2 || a.Items[0].Role != "result" || a.Items[1].Role != "result" {
		t.Fatal("only Git receipts expected")
	}
	r = *a.Ship
	stage, note = r.Stage, r.Note
	if stage != "done" || r.Commit != commit || r.MR != "https://example.invalid/merge_requests/1051" || r.Push != "fix/orbit-1051" || git("rev-list", "--count", "HEAD") != "2" {
		t.Fatal("step receipts", r, note)
	}
}
