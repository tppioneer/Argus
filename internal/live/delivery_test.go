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
	stage, note = deliverGit(repo, &r, "fix upload", nil, save)
	if stage != "done" || r.Commit != commit || r.MR != "https://example.invalid/merge_requests/1051" || r.Push != "fix/orbit-1051" || git("rev-list", "--count", "HEAD") != "2" {
		t.Fatal("step receipts", r, note)
	}
}
