package live

import (
	"argus.local/desktop/internal/agent"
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
