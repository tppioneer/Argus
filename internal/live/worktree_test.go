package live

import (
	"os"
	"path/filepath"
	"testing"
)

func TestTaskWorkspace(t *testing.T) {
	root := t.TempDir()
	repo := filepath.Join(root, "orbit")
	if err := os.Mkdir(repo, 0700); err != nil {
		t.Fatal(err)
	}
	git := func(args ...string) string {
		v, e := gitAt(repo, args...)
		if e != nil {
			t.Fatal(e)
		}
		return v
	}
	git("init", "-b", "main")
	git("config", "core.autocrlf", "false")
	git("config", "user.email", "argus@example.invalid")
	git("config", "user.name", "Argus")
	path := filepath.Join(repo, "sum.js")
	if e := os.WriteFile(path, []byte("module.exports = 1\n"), 0600); e != nil {
		t.Fatal(e)
	}
	git("add", "sum.js")
	git("commit", "-m", "baseline")
	s := &Service{directory: filepath.Join(root, "conversation"), projects: []Project{{ID: "p", Directory: repo, key: identity(repo)}}}
	a := newSession()
	a.Directory = repo
	a.ProjectID = "p"
	a.TaskID = uid()
	a.TaskBranch = "fix/orbit-1051"
	x, e := loadChange(repo, "sum.js", uid(), uid())
	if e != nil {
		t.Fatal(e)
	}
	x.Commit = git("rev-parse", "HEAD")
	x.After = "module.exports = 2\n"
	if e = s.apply(a, &x); e != nil {
		t.Fatal(e)
	}
	b := Batch{Sources: []string{"#1051 upload"}, Tasks: []Task{{ID: a.TaskID, Workspace: a.Workspace, Branch: a.TaskBranch, TreeKey: a.TreeKey, State: "interrupted", Sources: []int{1}, Checks: []string{"upload"}}}}
	if e = b.amend(BatchAction{Action: "link", Text: "#1056 relates to #1051", TaskID: a.TaskID}); e != nil {
		t.Fatal(e)
	}
	if e = b.amend(BatchAction{Action: "retry", TaskID: a.TaskID}); e != nil {
		t.Fatal(e)
	}
	task := b.Tasks[0]
	file, _ := os.ReadFile(path)
	edited, _ := os.ReadFile(filepath.Join(task.Workspace, "sum.js"))
	if !a.validTree() || string(file) != x.Before || string(edited) != x.After || len(task.Sources) != 2 || task.State != "ready" {
		t.Fatal("task continuity")
	}
}
