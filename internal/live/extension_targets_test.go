package live

import (
	"argus.local/desktop/internal/agent"
	"database/sql"
	"os"
	"path/filepath"
	"strings"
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
	t.Setenv("CODEX_HOME", t.TempDir())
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

func TestExtensionRecord(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)
	path := filepath.Join(home, "test.db")
	connect := func() *Service {
		db, err := sql.Open("sqlite", path)
		if err != nil {
			t.Fatal(err)
		}
		return &Service{db: db, catalog: agent.New(zFixture{})}
	}
	s := connect()
	targets, e := s.ListToolTargets("")
	if e != nil {
		t.Fatal(e)
	}
	u := targets[0]
	p, e := s.PreviewNativeChange(ToolRequest{Target: u.ID, Kind: "mcp", Action: "install", Name: "docs", Mode: "https", Source: "https://example.org/mcp"})
	if e != nil {
		t.Fatal(e)
	}
	r, e := s.ConfirmNativeChange(p.ID, p.Revision)
	if e != nil {
		t.Fatal(e)
	}
	s.db.Close()
	if e = os.MkdirAll(filepath.Dir(u.Config), 0700); e != nil {
		t.Fatal(e)
	}
	if e = os.WriteFile(u.Config, []byte(`{"mcp":{"servers":{"docs":{"url":"https://example.org/mcp"}}}}`), 0600); e != nil {
		t.Fatal(e)
	}
	s = connect()
	defer s.db.Close()
	updated, e := s.RecheckNativeChange(u.ID, r.ID)
	if e != nil || updated.Status != "原端已发现同名项 · 已配置" {
		t.Fatal(updated, e)
	}
}

func TestNativeCodexRegistration(t *testing.T) {
	bin := os.Getenv("ARGUS_EXT_CODEX")
	if bin == "" {
		t.Skip("local official binary")
	}
	home := t.TempDir()
	t.Setenv("CODEX_HOME", home)
	db, e := sql.Open("sqlite", filepath.Join(home, "test.db"))
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	s := &Service{db: db, catalog: agent.New(codexAdapter{paths: []string{bin}})}
	all, e := s.ListToolTargets("")
	if e != nil || len(all) == 0 {
		t.Fatal(e)
	}
	for _, name := range []string{"docs", "tickets"} {
		p, e := s.PreviewNativeChange(ToolRequest{Target: all[0].ID, Name: name, Mode: "json", Source: `{"url":"https://example.org/mcp"}`, Kind: "mcp", Action: "install"})
		if e != nil {
			t.Fatal(e)
		}
		r, e := s.ConfirmNativeChange(p.ID, p.Revision)
		if e != nil || !strings.HasPrefix(r.Status, "Codex 已回读") {
			t.Fatal(e, p.Route, r.Status)
		}
	}
	if len(toolCatalog(all).Items) != 2 {
		t.Fatal("catalog")
	}
}
func TestZCodeCatalogSources(t *testing.T) {
	home := t.TempDir()
	u := nativeTarget(agent.Installation{Agent: "zcode"}, home, "")
	for p, v := range map[string]string{u.Config: `{"mcp":{"servers":{"docs":{"url":"https://example.org"}}}}`, zCompatibility(u): `{"mcpServers":{"tickets":{"url":"https://example.org"}}}`} {
		if e := os.MkdirAll(filepath.Dir(p), 0700); e != nil {
			t.Fatal(e)
		}
		if e := os.WriteFile(p, []byte(v), 0600); e != nil {
			t.Fatal(e)
		}
	}
	c := toolCatalog([]ToolTarget{u})
	if len(c.Items) != 2 || c.Items[1].State != "已遮蔽" {
		t.Fatal(c.Items)
	}
}
func TestExtensionMarket(t *testing.T) {
	rows, e := parseMarket("mcp", []byte(`{"servers":[{"server":{"name":"org.example/service","version":"1.0.0","remotes":[{"type":"streamable-http","url":"https://example.org/mcp"}],"packages":[{"registryType":"npm","identifier":"package","version":"1.0.0"}]}}]}`))
	if e != nil || len(rows) != 2 || rows[1].Source != "package@1.0.0" {
		t.Fatal(rows, e)
	}
}
func TestSharedSkillInstall(t *testing.T) {
	t.Setenv("CODEX_HOME", t.TempDir())
	home := t.TempDir()
	dir := t.TempDir()
	if e := os.Mkdir(filepath.Join(dir, "assets"), 0700); e != nil {
		t.Fatal(e)
	}
	for name, text := range map[string]string{"SKILL.md": "# sample", "assets/info.txt": "test"} {
		if e := os.WriteFile(filepath.Join(dir, name), []byte(text), 0600); e != nil {
			t.Fatal(e)
		}
	}
	a, b := nativeTarget(agent.Installation{Agent: "codex"}, home, ""), nativeTarget(agent.Installation{Agent: "zcode"}, home, "")
	p, e := planNative(a, ToolRequest{Kind: "skill", Name: "sample", Source: dir, Mode: "folder", Action: "install"})
	if e != nil {
		t.Fatal(e)
	}
	status, stamp := installSkill(p)
	if stamp == "" || len(toolCatalog([]ToolTarget{a, b}).Items) != 2 {
		t.Fatal(status, stamp, toolCatalog([]ToolTarget{a, b}).Items)
	}
}
func TestNativeCodexPlugin(t *testing.T) {
	bin := os.Getenv("ARGUS_EXT_CODEX")
	if bin == "" {
		t.Skip("local official binary")
	}
	home := t.TempDir()
	t.Setenv("CODEX_HOME", home)
	dir := t.TempDir()
	for file, b := range map[string]string{
		".agents/plugins/marketplace.json":       `{"name":"samples","plugins":[{"name":"demo","source":{"source":"local","path":"./plugins/demo"},"policy":{"installation":"AVAILABLE","authentication":"ON_INSTALL"}}]}`,
		"plugins/demo/.codex-plugin/plugin.json": `{"name":"demo","version":"1.0.0","description":"example","skills":"./skills/"}`,
		"plugins/demo/skills/demo/SKILL.md":      "# example"} {
		path := filepath.Join(dir, file)
		if e := os.MkdirAll(filepath.Dir(path), 0700); e != nil {
			t.Fatal(e)
		}
		if e := os.WriteFile(path, []byte(b), 0600); e != nil {
			t.Fatal(e)
		}
	}
	db, e := sql.Open("sqlite", filepath.Join(home, "test.db"))
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	s := &Service{db: db, catalog: agent.New(codexAdapter{paths: []string{bin}})}
	all, e := s.ListToolTargets("")
	if e != nil || len(all) == 0 {
		t.Fatal(e)
	}
	for _, step := range []struct{ mode, name, source, status string }{{"marketplace", "samples", dir, "市场已登记"}, {"plugin", "demo", "samples", "已安装并启用"}} {
		p, e := s.PreviewNativeChange(ToolRequest{Target: all[0].ID, Name: step.name, Mode: step.mode, Source: step.source, Kind: "plugin", Action: "install"})
		if e != nil {
			t.Fatal(e)
		}
		r, e := s.ConfirmNativeChange(p.ID, p.Revision)
		if e != nil || !strings.HasPrefix(r.Status, step.status) {
			t.Fatal(e, p.Route, r.Status)
		}
	}
}
func TestNativeACPInventory(t *testing.T) {
	home := t.TempDir()
	t.Setenv("DSH_HOME", home)
	t.Setenv("OPENCODE_CONFIG", filepath.Join(home, "opencode.json"))
	targets := []ToolTarget{}
	for name, raw := range map[string]string{"dsh": "- id: mcp-manager\n  config:\n    servers:\n      wiki: {}\n", "opencode-acp": `{"mcp":{"docs":{"type":"remote"}}}`, "agy": `{"mcpServers":{"tickets":{"serverUrl":"https://example.org"}}}`} {
		u := nativeTarget(agent.Installation{Agent: name}, home, "")
		if e := os.MkdirAll(filepath.Dir(u.Config), 0700); e != nil {
			t.Fatal(e)
		}
		if e := os.WriteFile(u.Config, []byte(raw), 0600); e != nil {
			t.Fatal(e)
		}
		targets = append(targets, u)
	}
	if len(toolCatalog(targets).Items) != 3 {
		t.Fatal("ACP inventory")
	}
}
func TestInstallAdvicePrompt(t *testing.T) {
	u := nativeTarget(agent.Installation{Agent: "zcode"}, t.TempDir(), "")
	p, e := planNative(u, ToolRequest{Kind: "mcp", Name: "docs", Action: "install", Mode: "https", Source: "https://example.org/mcp"})
	if e != nil {
		t.Fatal(e)
	}
	text := installPrompt(p)
	if !strings.Contains(text, "zcode") || !strings.Contains(text, "仅规划") {
		t.Fatal(text)
	}
	a := newSession()
	a.InstallAdvice = true
	if !a.restrictedContext() {
		t.Fatal("restricted session")
	}
}

func TestExtensionWorkspaceMention(t *testing.T) {
	dir := t.TempDir()
	if e := os.WriteFile(filepath.Join(dir, "sample.go"), []byte("package sample"), 0600); e != nil {
		t.Fatal(e)
	}
	a := newSession()
	a.Directory = dir
	a.Thread = "native"
	a.Installation.Agent = "codex"
	a.Installation.Features.MentionInput = true
	a.link = &link{}
	s := Service{sessions: map[string]*session{"current": a}}
	refs := s.SuggestReferences("current", "@", "sample")
	if len(refs) != 1 || !a.validRefs(refs) {
		t.Fatal(refs)
	}
	parts := a.input(Item{Text: "review", References: refs})["input"].([]object)
	if len(parts) != 1 || !strings.Contains(parts[0]["text"].(string), "sample.go") {
		t.Fatal(parts)
	}
}

func TestSkillBackupRestore(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)
	dir := t.TempDir()
	if e := os.WriteFile(filepath.Join(dir, "SKILL.md"), []byte("# demo"), 0600); e != nil {
		t.Fatal(e)
	}
	db, e := sql.Open("sqlite", filepath.Join(home, "test.db"))
	if e != nil {
		t.Fatal(e)
	}
	defer db.Close()
	s := &Service{db: db, catalog: agent.New(zFixture{})}
	targets, e := s.ListToolTargets("")
	if e != nil {
		t.Fatal(e)
	}
	request := ToolRequest{Target: targets[0].ID, Name: "demo", Kind: "skill", Source: dir, Mode: "folder"}
	for _, action := range []string{"install", "remove", "restore"} {
		request.Action = action
		p, e := s.PreviewNativeChange(request)
		if e != nil {
			t.Fatal(action, e)
		}
		r, e := s.ConfirmNativeChange(p.ID, p.Revision)
		if e != nil || !r.Owned {
			t.Fatal(action, r.Status, e)
		}
		request.Previous = r.ID
	}
	if len(toolCatalog(targets).Items) != 1 {
		t.Fatal("skill missing")
	}
}
