package live

import (
	"argus.local/desktop/internal/agent"
	"os"
	"path/filepath"
	"strings"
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
	s, err := open(root, []string{})
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	project, err := s.register(repo)
	if err != nil {
		t.Fatal(err)
	}
	a := newSession()
	a.Directory = repo
	a.ProjectID = project.ID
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
	a.ID = uid()
	a.BatchID = uid()
	a.State = "ready"
	a.Title = "upload"
	b.ID = a.BatchID
	b.ProjectID = project.ID
	b.BotID = uid()
	b.State = "done"
	b.Tasks[0].State = "verified"
	b.Tasks[0].SessionID = a.ID
	if _, e = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,'{}')", b.BotID, project.ID); e != nil {
		t.Fatal(e)
	}
	if e = s.saveBatch(&b); e != nil {
		t.Fatal(e)
	}
	s.sessions[a.ID] = a
	s.order = []string{a.ID}
	if e = s.commit(a, nil); e != nil {
		t.Fatal(e)
	}
	a.Changes = []Change{x}
	ref, err := s.OpenReference(a.ID, x.Path)
	if err != nil || ref.Text != x.After {
		t.Fatal("read changed source", err)
	}
	large := strings.Repeat("// source line\n", 7500)
	pathRef := filepath.Join(a.Workspace, "example.ts")
	if e = os.WriteFile(pathRef, []byte(large), 0600); e != nil {
		t.Fatal(e)
	}
	a.put(Item{ID: uid(), Role: "assistant", Text: "example.ts#L12-L20 " + pathRef + ":12"})
	for _, link := range []string{"example.ts#L12-L20", pathRef + ":12"} {
		page, e := s.OpenReference(a.ID, link)
		if e != nil || page.Line != 12 || page.Text != large || page.Path != "example.ts" {
			t.Fatal("preview", e)
		}
	}
	verifyBotReferences(t, s, b, a, x)
	if e = os.Remove(pathRef); e != nil {
		t.Fatal(e)
	}
	rows, e := s.ArchivePreview()
	if e != nil {
		t.Fatal(e)
	}
	if _, e = s.Archive([]ArchiveRequest{{ID: a.ID, Token: rows[0].Token, LocalOnly: true}}); e != nil || !a.Archived || !a.validTree() {
		t.Fatal("archive", e)
	}
	if _, e = gitAt(a.Workspace, "commit", "-am", "fix upload"); e != nil {
		t.Fatal(e)
	}
	rows, e = s.ArchivePreview()
	if e != nil || rows[0].Protect != "" {
		t.Fatal(e, rows)
	}
	if _, e = s.Archive([]ArchiveRequest{{ID: a.ID, Token: rows[0].Token, Clean: true}}); e != nil || !a.Cleaned {
		t.Fatal("cleanup", e)
	}
	if git("branch", "--show-current") != "main" {
		t.Fatal("original checkout")
	}
}

func TestReadSelection(t *testing.T) {
	b := Batch{ID: uid(), ProjectID: "orbit", Mode: "read", State: "approved"}
	for _, title := range []string{"upload", "search", "order"} {
		b.Tasks = append(b.Tasks, Task{ID: title, Title: title, Mode: "read", State: "ready"})
	}
	if e := b.groupReads(); e != nil {
		t.Fatal(e)
	}
	d := b.ReadScope
	if e := b.allowReads(Resolution{RequestID: d.ID, Revision: 1, Scope: d.Scope, ExecutionID: b.ID, Answers: map[string]string{"order": "read", "upload": "read"}}); e != nil {
		t.Fatal(e)
	}
	if len(b.ReadScope.Questions[0].Options) != 1 || b.ReadScope.Questions[0].Options[0].Label != "search" || !b.eligible(b.Tasks[2]) {
		t.Fatal("read selection")
	}
}

func TestStandaloneWorkspace(t *testing.T) {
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
	s, err := open(root, []string{})
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	project, err := s.register(repo)
	if err != nil {
		t.Fatal(err)
	}
	a := newSession()
	a.Directory = repo
	a.ProjectID = project.ID
	a.ID = uid()
	info := agent.Installation{Features: agent.Features{Worktree: true}}
	if e := os.WriteFile(path, []byte("local edit"), 0600); e != nil {
		t.Fatal(e)
	}
	refs := s.InputCandidates(InputQuery{ProjectID: project.ID, Trigger: "@", Query: "sum.js"})
	if len(refs) != 1 {
		t.Fatal(refs)
	}
	if e := s.requestTree(a, info, nil, nil, refs...); e != nil {
		t.Fatal(e)
	}
	x, e := a.proposedChange("sum.js", uid(), uid())
	if e != nil || !a.validRefs(refs) || a.checkIsolation() != nil || a.protocolDirectory() != a.Workspace || x.Branch != a.TaskBranch || x.Before != "module.exports = 1\n" {
		t.Fatal("first request must use a checked out branch", e)
	}
	a.Thread = "local-thread"
	if a.threadCall(nil).params["cwd"] != a.Workspace || a.start(Item{ID: uid(), Text: "check", Role: "user"}).params["cwd"] != a.Workspace {
		t.Fatal("resume and turn cwd")
	}
	x.After = "module.exports = 2\n"
	if e = s.apply(a, &x); e != nil {
		t.Fatal(e)
	}
	expected, wantErr := os.Stat(filepath.Join(root, "worktrees", a.ID))
	actual, gotErr := os.Stat(a.writeDir())
	if wantErr != nil || gotErr != nil || !os.SameFile(expected, actual) || !a.validTree() {
		t.Fatal("dedicated checkout expected")
	}
	written, err := os.ReadFile(filepath.Join(a.writeDir(), x.Path))
	if err != nil || string(written) != x.After {
		t.Fatal("apply to dedicated checkout", err)
	}
	original, err := os.ReadFile(path)
	if err != nil || string(original) != "local edit" || git("branch", "--show-current") != "main" {
		t.Fatal("preserve original")
	}
}

// The discussion and the task cite the same name. Read the original project
// for the discussion and the checked-out task revision for the receipt/report.
func verifyBotReferences(t *testing.T, s *Service, b Batch, a *session, change Change) {
	t.Helper()
	check := func(e error) {
		t.Helper()
		if e != nil {
			t.Fatal(e)
		}
	}
	q := BotReference{BotID: b.BotID, ConversationID: b.ConversationID, MessageID: uid(), Part: "body", Ref: "sum.js#L1"}
	_, err := s.db.Exec("INSERT INTO bot_messages(id,conversation,kind,body) VALUES(?,?,'discussion',?)", q.MessageID, q.ConversationID, "[实现](sum.js#L1)")
	check(err)
	read := func(want string) {
		t.Helper()
		page, e := s.OpenBotReference(q)
		check(e)
		if page.Text != want || page.Line != 1 || page.Path != "sum.js" {
			t.Fatal("incorrect Bot source", page)
		}
	}
	read(change.Before)
	q.MessageID = uid()
	refs := []Evidence{{SessionID: a.ID, TaskID: a.TaskID, Title: "登录回调", ExecutionID: uid(), ResultID: uid()}}
	report := citedReport{Sources: refs, Findings: []Finding{{Kind: "fact", Text: "见 sum.js#L1", Refs: refs}}}
	_, err = s.db.Exec("INSERT INTO bot_messages(id,conversation,kind,body,ref) VALUES(?,?,'summary',?,?)", q.MessageID, q.ConversationID, "已核对 1 项执行回执。\n• 登录回调 · Codex · 已分析\n见 sum.js#L1", b.ID)
	check(err)
	_, err = s.db.Exec("INSERT INTO bot_wakes(id,batch,conversation,condition,selection,state,summary) VALUES(?,?,?,'results','[]','complete',?)", q.MessageID, b.ID, q.ConversationID, string(encode(report)))
	check(err)
	q.Part = "receipt"
	read(change.After)
	q.Part = "finding"
	read(change.After)
}
