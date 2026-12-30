package live

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"

	"argus.local/desktop/internal/agent"
)

// Six live readers retain their own working directory across the next two
// attachments. Only explicit discovery should observe an external change.
func TestNativeExtensionWorktrees(t *testing.T) {
	base := t.TempDir()
	repo := filepath.Join(base, "repo")
	home := filepath.Join(base, "home")
	t.Setenv("CODEX_HOME", filepath.Join(home, ".codex"))
	t.Setenv("DSH_HOME", filepath.Join(home, ".dsh"))
	if e := os.MkdirAll(repo, 0700); e != nil {
		t.Fatal(e)
	}
	git := func(args ...string) {
		if _, e := gitAt(repo, args...); e != nil {
			t.Fatal(e)
		}
	}
	git("init", "-b", "main")
	git("-c", "user.email=test@example.invalid", "-c", "user.name=Argus", "commit", "--allow-empty", "-m", "example")
	ids := []string{"codex", "opencode", "opencode-acp", "zcode", "dsh", "agy"}
	type reader struct {
		target ToolTarget
		name   string
		root   string
	}
	var readers []reader
	add := func(n int) {
		name := fmt.Sprintf("area-%d", n)
		path := filepath.Join(base, name)
		git("worktree", "add", "--detach", path, "HEAD")
		target := nativeTarget(agent.Installation{Agent: ids[n%len(ids)]}, home, path)
		dir := filepath.Join(target.Skills, name)
		if e := os.MkdirAll(dir, 0700); e != nil {
			t.Fatal(e)
		}
		if e := os.WriteFile(filepath.Join(dir, "SKILL.md"), []byte("# "+name), 0600); e != nil {
			t.Fatal(e)
		}
		readers = append(readers, reader{target, name, path})
	}
	for n := range 6 {
		add(n)
	}
	check := func() {
		start := time.Now()
		done := make(chan bool, len(readers))
		for _, v := range readers {
			go func() {
				c := toolCatalog([]ToolTarget{v.target})
				done <- len(c.Items) == 1 && c.Items[0].Name == v.name && c.Items[0].TargetID == v.target.ID
			}()
		}
		for range readers {
			if !<-done {
				t.Fatal("marker mismatch")
			}
		}
		t.Logf("%d parallel catalog reads %s", len(readers), time.Since(start))
	}
	check()
	first := &readers[0]
	next := "area-new"
	if e := os.Rename(filepath.Join(first.target.Skills, first.name), filepath.Join(first.target.Skills, next)); e != nil {
		t.Fatal(e)
	}
	first.name = next
	add(6)
	add(7)
	check()
	for _, v := range readers {
		git("worktree", "remove", "--force", v.root)
	}
}
