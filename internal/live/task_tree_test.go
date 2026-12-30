package live

import (
	"os"
	"path/filepath"
	"testing"
)

func TestBotWorkspaceReservation(t *testing.T) {
	root := t.TempDir()
	s, err := open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	git := func(args ...string) string {
		result, e := gitAt(s.directory, args...)
		if e != nil {
			t.Fatal(e)
		}
		return result
	}
	git("init", "-b", "main")
	git("-c", "user.name=Argus", "-c", "user.email=argus@example.invalid", "commit", "--allow-empty", "-m", "base")
	if err = os.WriteFile(filepath.Join(s.directory, "personal.txt"), []byte("draft"), 0600); err != nil {
		t.Fatal(err)
	}
	bot := ProjectBot{ID: uid(), ProjectID: useDefaultProject(t, s).ID, Revision: 1}
	if _, err = s.db.Exec("INSERT INTO project_bots VALUES(?,?,?,?)", bot.ID, bot.ProjectID, 1, string(encode(bot))); err != nil {
		t.Fatal(err)
	}
	topic, err := s.OpenBotConversation(bot.ID)
	if err != nil {
		t.Fatal(err)
	}
	b := Batch{ID: uid(), Contract: 1, Version: 1, ConversationID: topic.ID, BotID: bot.ID, ProjectID: bot.ProjectID, State: "running", Authorization: uid(), Mode: "verify", Sources: []string{"上传", "下载"}}
	for i, branch := range []string{"fix/a", "fix/b"} {
		b.Tasks = append(b.Tasks, Task{ID: uid(), State: "ready", Title: b.Sources[i], Branch: branch, Sources: []int{i + 1}, Mode: "verify", Agent: "codex", Program: "codex"})
	}
	for i := range b.Tasks {
		b.grantTask(&b.Tasks[i], selectedTasks(b, nil), "approval", uid())
	}
	if err = s.saveBatch(&b); err != nil {
		t.Fatal(err)
	}
	for i := range b.Tasks {
		b.launch = i + 1
		if err = s.prepareTaskTree(&b, i, s.directory); err != nil {
			t.Fatal(err)
		}
	}
	restored, err := batchFrom(s.db, b.ID)
	if err != nil {
		t.Fatal(err)
	}
	if err = s.prepareTaskTree(&restored, 0, s.directory); err != nil {
		t.Fatal(err)
	}
	first, second := restored.Tasks[0], restored.Tasks[1]
	if first.Workspace == second.Workspace || first.TreeKey != b.Tasks[0].TreeKey || first.Lease.Baseline != git("rev-parse", "HEAD") || branch(second.Workspace) != "fix/b" {
		t.Fatal("worktree ownership")
	}
	if raw, e := os.ReadFile(filepath.Join(s.directory, "personal.txt")); e != nil || string(raw) != "draft" {
		t.Fatal("project draft", e)
	}
}
