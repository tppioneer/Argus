package live

import (
	"database/sql"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"argus.local/desktop/internal/agent"
)

func copyWorkspace(t *testing.T) *Service {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)
	t.Setenv("CODEX_HOME", filepath.Join(home, ".codex"))
	db, e := sql.Open("sqlite", filepath.Join(home, "workspace.db"))
	if e != nil {
		t.Fatal(e)
	}
	t.Cleanup(func() { db.Close() })
	project := t.TempDir()
	return &Service{db: db, projects: []Project{{ID: "sample", Directory: project, key: identity(project)}}, catalog: agent.New(zFixture{}, agyFixture{})}
}

func copyExample(t *testing.T, path, value string) {
	t.Helper()
	if e := os.MkdirAll(filepath.Dir(path), 0700); e != nil {
		t.Fatal(e)
	}
	if e := os.WriteFile(path, []byte(value), 0600); e != nil {
		t.Fatal(e)
	}
}

func TestCopySkillBetweenAgents(t *testing.T) {
	s := copyWorkspace(t)
	targets, e := s.ListToolTargets("")
	if e != nil {
		t.Fatal(e)
	}
	for n, target := range targets {
		dir := filepath.Join(target.Skills, "review")
		copyExample(t, filepath.Join(dir, "SKILL.md"), "---\nname: review\n---\n# Review")
		copyExample(t, filepath.Join(dir, "assets", "rules.md"), []string{"New rules", "Original rules"}[n])
	}
	c, e := s.ReadNativeCatalog("")
	if e != nil || len(c.Items) != 2 {
		t.Fatal(e, c.Items)
	}
	q := CopyRequest{Group: c.Items[0].Group}
	p, e := s.PreviewToolCopy(q)
	if e != nil || !p.Different || len(p.Sources) != 2 || p.Source != "" {
		t.Fatal(p, e)
	}
	for _, src := range p.Sources {
		if src.Target == targets[0].ID {
			q.Source = src.ID
		}
	}
	p, e = s.PreviewToolCopy(q)
	if e != nil || len(p.Targets) != 1 || !p.Targets[0].Overwrite {
		t.Fatal(p, e)
	}
	dest := p.Targets[0]
	r, e := s.ConfirmToolCopy(dest.Ticket, true)
	if e != nil || !r.OK {
		t.Fatal(r, e)
	}
	check := func(expected string) {
		b, e := os.ReadFile(filepath.Join(dest.Path, "assets", "rules.md"))
		if e != nil || string(b) != expected {
			t.Fatal(e, string(b))
		}
	}
	check("New rules")
	history, e := s.ReadNativeOperation(dest.Target)
	if e != nil || len(history) != 1 || history[0].Backup == "" {
		t.Fatal(history, e)
	}
	plan, e := s.PreviewNativeChange(ToolRequest{Target: dest.Target, Previous: history[0].ID, Name: "review", Kind: "skill", Mode: "folder", Action: "restore"})
	if e != nil {
		t.Fatal(e)
	}
	if r, e := s.ConfirmNativeChange(plan.ID, plan.Revision); e != nil || !r.Owned {
		t.Fatal(e, r)
	}
	check("Original rules")
}

func TestCopyMCPIntoProject(t *testing.T) {
	s := copyWorkspace(t)
	targets, e := s.ListToolTargets("")
	if e != nil {
		t.Fatal(e)
	}
	copyExample(t, targets[0].Config, `{"mcp":{"servers":{"docs":{"url":"https://example.org/mcp","headers":{"Authorization":"Bearer demo-value"}}}}}`)
	dest, e := s.ListToolTargets("sample")
	if e != nil {
		t.Fatal(e)
	}
	copyExample(t, dest[1].Config, "{\n// user settings\n\"mcpServers\":{\"wiki\":{\"serverUrl\":\"https://example.org/wiki\"}},\n}")
	c, e := s.ReadNativeCatalog("")
	if e != nil || len(c.Items) != 1 {
		t.Fatal(e)
	}
	p, e := s.PreviewToolCopy(CopyRequest{Group: c.Items[0].Group, Destination: "sample", Auth: true})
	if e != nil || len(p.Targets) != 1 || strings.Contains(string(encode(p)), "demo-value") {
		t.Fatal(e)
	}
	r, e := s.ConfirmToolCopy(p.Targets[0].Ticket, false)
	if e != nil || !r.OK {
		t.Fatal(e, r)
	}
	data, e := nativeConfig(dest[1].Config)
	entries := nativeMap(data["mcpServers"])
	doc := nativeMap(entries["docs"])
	if e != nil || len(entries) != 2 || doc["serverUrl"] != "https://example.org/mcp" || nativeMap(doc["headers"])["Authorization"] != "Bearer demo-value" {
		t.Fatal("project service")
	}
	history, e := s.ReadNativeOperation(dest[1].ID)
	if e != nil || len(history) != 1 || strings.Contains(string(encode(history)), "demo-value") {
		t.Fatal("receipt")
	}
}

func TestCopyLocalMCPToCodex(t *testing.T) {
	target := ToolTarget{Agent: "codex", Config: filepath.Join(t.TempDir(), "config.toml")}
	copyExample(t, target.Config, "[mcp_servers.wiki]\nurl='https://example.org/wiki'\n")
	raw, e := mcpPatch(target, "docs", mcpTransfer{Command: []string{"node", "tools.js"}, Env: map[string]string{"LANG": "en"}})
	if e != nil || !writeMCP(target.Config, configStamp(target.Config), raw) {
		t.Fatal(e)
	}
	cfg, e := nativeConfig(target.Config)
	if e != nil || len(nativeMap(cfg["mcp_servers"])) != 2 {
		t.Fatal(e)
	}
}

func TestCopyOpenCodeReference(t *testing.T) {
	target := ToolTarget{Agent: "opencode", Config: filepath.Join(t.TempDir(), "opencode.jsonc")}
	copyExample(t, target.Config, "{\n // original settings\n \"mcp\":{},\n}")
	raw, e := mcpPatch(target, "docs", mcpTransfer{URL: "https://example.org/mcp", BearerEnv: "DOCS_KEY"})
	if e != nil || !writeMCP(target.Config, configStamp(target.Config), raw) {
		t.Fatal(e)
	}
	item := NativeItem{Name: "docs", path: target.Config}
	v, e := transferableMCP(target, item, true)
	if e != nil || v.BearerEnv != "DOCS_KEY" || !strings.Contains(string(raw), "// original settings") {
		t.Fatal("credential reference")
	}
	config, e := v.native(ToolTarget{Agent: "codex"})
	if e != nil || config["bearer_token_env_var"] != "DOCS_KEY" {
		t.Fatal("Codex credential reference")
	}
}
