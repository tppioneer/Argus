package live

import (
	"argus.local/desktop/internal/agent"
	"os"
	"path/filepath"
	"testing"
)

func TestNativeToolProfiles(t *testing.T) {
	home := t.TempDir()
	project := t.TempDir()
	for _, name := range []string{"codex", "zcode", "opencode", "opencode-acp", "dsh", "agy"} {
		inst := agent.Installation{Agent: name, Path: filepath.Join(home, name), Transport: "local"}
		u, p := nativeTarget(inst, home, ""), nativeTarget(inst, home, project)
		if u.ID == p.ID || p.Scope != "project" || u.Config == p.Config || u.Skills == p.Skills || p.Shared != filepath.Join(project, ".agents", "skills") {
			t.Fatal(name)
		}
	}
}
func TestNativeCatalog(t *testing.T) {
	home := t.TempDir()
	u := nativeTarget(agent.Installation{Agent: "codex"}, home, "")
	dir := filepath.Join(u.Skills, "review")
	if err := os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Dir(u.Config), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(u.Config, []byte("[mcp_servers.docs]\nurl='https://example.org/mcp'\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "SKILL.md"), []byte("# Review"), 0600); err != nil {
		t.Fatal(err)
	}
	c := toolCatalog([]ToolTarget{u})
	if len(c.Items) != 2 || c.Items[0].Name != "docs" || c.Items[1].Kind != "skill" {
		t.Fatal(c.Items)
	}
}
