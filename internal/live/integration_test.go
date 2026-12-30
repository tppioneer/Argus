package live

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

// The five independent fixes share a known baseline. Each task keeps its own
// execution receipt even after the user selects all five for integration.
func TestFiveTaskIntegration(t *testing.T) {
	program, e := exec.LookPath("node")
	if e != nil {
		t.Skip("Node is required for the JS task journey")
	}
	root := t.TempDir()
	s, e := open(root, nil)
	if e != nil {
		t.Fatal(e)
	}
	defer func() {
		if s != nil {
			Close(s)
		}
	}()
	dir := s.directory
	git := func(args ...string) string {
		v, e := gitAt(dir, args...)
		if e != nil {
			t.Fatal(e)
		}
		return v
	}
	git("init", "-b", "main")
	git("config", "user.name", "Argus")
	git("config", "user.email", "argus@example.invalid")
	files := []string{"search", "amount", "pages", "orders", "orders"}
	names := []string{"restore", "total", "page", "cancel", "submit"}
	var suite string
	sources := map[string]string{}
	for i, name := range names {
		file := files[i] + ".js"
		sources[file] += "exports." + name + " = () => false;\n\n"
		suite += fmt.Sprintf("require('node:test')('%s',()=>require('node:assert').ok(require('./%s').%s()))\n", name, file, name)
	}
	sources["fix.test.js"] = suite
	for f, v := range sources {
		if e = os.WriteFile(filepath.Join(dir, f), []byte(v), 0600); e != nil {
			t.Fatal(e)
		}
	}
	git("add", ".")
	git("commit", "-m", "five known issues")
	base := git("rev-parse", "HEAD")
	b := Batch{ID: uid(), BotID: uid(), ProjectID: useDefaultProject(t, s).ID, Mode: "verify", State: "running", Authorization: "verify", Sources: names}
	if _, e = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", b.BotID, b.ProjectID, string(encode(ProjectBot{ID: b.BotID, ProjectID: b.ProjectID}))); e != nil {
		t.Fatal(e)
	}
	var ids []string
	for i, name := range names {
		task := Task{ID: uid(), Title: name, SessionID: uid(), ExecutionID: uid(), Mode: "verify", State: "running", Branch: "fix/" + name, ScopeCount: 1, ScopeRevision: 1, Sources: []int{i + 1}, Checks: []string{name}}
		b.Tasks = append(b.Tasks, task)
		ids = append(ids, task.ID)
	}
	if e = s.saveBatch(&b); e != nil {
		t.Fatal(e)
	}
	for i, task := range b.Tasks {
		a := newSession()
		a.Session = Session{ID: task.SessionID, TaskID: task.ID, ExecutionID: task.ExecutionID, TaskBranch: task.Branch, BatchID: b.ID, ProjectID: b.ProjectID, Directory: dir, State: "testing"}
		current, err := batchFrom(s.db, b.ID)
		if err != nil {
			t.Fatal(err)
		}
		a.Installation.Agent = "codex"
		a.initialBatch = &current
		s.sessions[a.ID] = a
		x, err := loadChange(dir, files[i]+".js", a.ExecutionID, uid())
		if err != nil {
			t.Fatal(err)
		}
		x.Commit = base
		x.After = strings.Replace(x.Before, task.Title+" = () => false", task.Title+" = () => true", 1)
		x.Program, x.Args, x.TestName = program, []string{"--test"}, task.Title
		if err = s.apply(a, &x); err != nil {
			t.Fatal(err)
		}
		a.Changes = []Change{x}
		if err = s.commit(a, &Command{ID: x.CommandID, Action: "send"}); err != nil {
			t.Fatal(err)
		}
		ctx, cancel := context.WithCancel(context.Background())
		s.wg.Add(1)
		s.runCheck(ctx, cancel, a, x)
		s.wg.Wait()
		result := a.Changes[0]
		if result.State != "scoped" || len(result.Tests.Existing) != 4 || result.Tests.Related.Passed != 1 || len(result.Tests.Added) != 0 {
			t.Fatalf("%s: %+v", result.State, result.Tests)
		}
	}
	b, e = batchFrom(s.db, b.ID)
	if e != nil || b.State != "done" {
		t.Fatal(e, b.State)
	}
	b, e = s.ControlBatch(BatchAction{BatchID: b.ID, Action: "integrate", Revision: b.Revision, Text: string(encode(ids))})
	if e != nil {
		t.Fatal(e)
	}
	if !b.Integrations[0].Passed || b.Integrations[0].Full.Passed != 5 {
		t.Fatalf("%+v", b.Integrations[0])
	}
	if git("status", "--porcelain") != "" || git("rev-parse", "HEAD") != base {
		t.Fatal("source workspace changed")
	}
	Close(s)
	s, e = open(root, nil)
	if e != nil {
		t.Fatal(e)
	}
	b, e = batchFrom(s.db, b.ID)
	if e != nil || len(b.Integrations) != 1 {
		t.Fatal(e)
	}
	for _, task := range b.Tasks {
		a := s.sessions[task.SessionID]
		x := a.Changes[0]
		body, e := os.ReadFile(filepath.Join(a.Workspace, x.Path))
		if e != nil || string(body) != x.After || !s.integratedChange(a, x) || x.Tests.Full.Exit != 1 || task.Mode != "verify" || a.Ship != nil {
			t.Fatal(task.Title, e)
		}
	}
}
