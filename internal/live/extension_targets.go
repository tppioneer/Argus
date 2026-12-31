package live

import (
	"context"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"argus.local/desktop/internal/agent"
)

// A target identifies an installation, its channel and the actual scope.
// Never accept paths or executable names from the renderer as target IDs.
type ToolTarget struct {
	ID, Agent, Source, Channel, Scope, Version, Config, Skills, Shared, Guide string
	Commands                                                                  []string
	program, root                                                             string
}

type extensionProvider func(*ToolTarget, scopePaths)

type scopePaths struct {
	join          func(...string) string
	override      func(string, string) string
	base, project string
}

func codexExtensions(t *ToolTarget, paths scopePaths) {
	t.Config = filepath.Join(paths.override("CODEX_HOME", paths.join(".codex")), "config.toml")
	t.Skills = t.Shared
	t.Guide = "Codex · mcp list / get，项目配置需要原端信任"
}
func zcodeExtensions(t *ToolTarget, paths scopePaths) {
	t.Config = paths.join(".zcode", "cli", "config.json")
	if paths.project != "" {
		t.Config = paths.join(".zcode", "config.json")
	}
	t.Skills = paths.join(".zcode", "skills")
	t.Channel = "独立 CLI"
	t.Guide = "ZCode 独立版 · 使用原生配置，/mcp status 核对。插件由原端管理"
	if zDesktopLayout(t.program) {
		t.Channel = "桌面内置"
		t.Guide = "ZCode 桌面版 → MCP → 新建或导入，插件页管理附带服务。保存后返回复查"
	}
	if paths.project != "" {
		t.Guide += "。请先在原端核对项目信任，不能从配置推断执行许可"
	}
}
func openExtensions(t *ToolTarget, paths scopePaths) {
	dir := paths.override("OPENCODE_CONFIG_DIR", filepath.Join(paths.override("XDG_CONFIG_HOME", paths.join(".config")), "opencode"))
	if paths.project != "" {
		dir = paths.join(".opencode")
	}
	t.Skills = filepath.Join(dir, "skills")
	if paths.project != "" {
		dir = paths.base
	}
	t.Config = paths.override("OPENCODE_CONFIG", filepath.Join(dir, "opencode.json"))
	t.Guide = "OpenCode · mcp add，按当前版本选择范围"
	t.Guide = acpNotice(*t)
}
func dshExtensions(t *ToolTarget, paths scopePaths) {
	dir := paths.override("DSH_HOME", paths.join(".dsh"))
	t.Config = filepath.Join(dir, "profiles", "acp", "cordis.patch.yml")
	t.Skills = filepath.Join(dir, "skills")
	t.Guide = "DeepSeek Harness · Settings，核对当前 profile 挂载的 Manager"
	t.Guide = acpNotice(*t)
}
func agyExtensions(t *ToolTarget, paths scopePaths) {
	dir := paths.join(".gemini", "config")
	if paths.project != "" {
		dir = paths.join(".agents")
	}
	t.Config = filepath.Join(dir, "mcp_config.json")
	t.Skills = filepath.Join(dir, "skills")
	t.Guide = "Antigravity · mcp list，ACP 需单独核对"
	t.Guide = acpNotice(*t)
}
func nativeTarget(i agent.Installation, home, project string) ToolTarget {
	t := ToolTarget{Agent: i.Agent, Source: i.Source, Channel: i.Transport, program: i.Path, Scope: "user", Commands: []string{}}
	base := home
	if project != "" {
		base = project
		t.Scope = "project"
	}
	join := func(parts ...string) string { return filepath.Join(append([]string{base}, parts...)...) }
	override := func(key, fallback string) string {
		if p := os.Getenv(key); project == "" && localPath(p) {
			return filepath.Clean(p)
		}
		return fallback
	}
	t.root = base
	t.Shared = join(".agents", "skills")
	configure := channelFor(i.Agent).extensions
	if configure == nil {
		return ToolTarget{}
	}
	configure(&t, scopePaths{join, override, base, project})
	stamp := ""
	if f, e := os.Stat(i.Path); e == nil {
		stamp = digest(encode([]any{f.Size(), f.ModTime()}))
	}
	t.ID = digest(encode([]string{i.Agent, i.Path, stamp, t.Channel, t.Config, t.Skills, base}))
	return t
}

func (s *Service) ListToolTargets(projectID string) ([]ToolTarget, error) {
	s.mu.Lock()
	if s.closed || s.broken {
		s.mu.Unlock()
		return nil, unavailable
	}
	var project string
	if projectID != "" {
		p, err := s.botProject(projectID)
		if err != nil {
			s.mu.Unlock()
			return nil, err
		}
		project = p.Directory
	}
	s.mu.Unlock()
	home, err := os.UserHomeDir()
	if err != nil || !localPath(home) {
		return nil, unavailable
	}
	out := []ToolTarget{}
	for _, i := range s.catalog.Discover() {
		if t := nativeTarget(i, home, project); t.ID != "" {
			out = append(out, t)
		}
	}
	return out, nil
}

func (s *Service) toolTarget(project, id string) (ToolTarget, error) {
	all, err := s.ListToolTargets(project)
	if err != nil {
		return ToolTarget{}, err
	}
	for _, t := range all {
		if t.ID == id {
			return t, nil
		}
	}
	return ToolTarget{}, stale
}

var toolVersion = regexp.MustCompile(`\b\d+\.\d+\.\d+([-+][a-zA-Z0-9.-]+)?`)

func (t ToolTarget) has(cmd string) bool {
	for _, c := range t.Commands {
		if cmd == c {
			return true
		}
	}
	return false
}
func (s *Service) CheckToolTarget(project, id string) (ToolTarget, error) {
	t, e := s.toolTarget(project, id)
	if e != nil {
		return t, e
	}
	ctx, cancel := context.WithTimeout(context.Background(), 12*time.Second)
	defer cancel()
	dir, e := os.MkdirTemp("", "argus-help-")
	if e != nil {
		return t, unavailable
	}
	defer os.RemoveAll(dir)
	help := func(args ...string) string {
		cmd := agentCommand(ctx, t.program, args...)
		cmd.Dir = dir
		cmd.WaitDelay = time.Second
		cmd.Env = append(isolatedEnv("NODE_OPTIONS=", "NODE_PATH=", "CODEX_", "OPENCODE_", "DSH_", "HOME=", "USERPROFILE=", "XDG_", "APPDATA=", "LOCALAPPDATA="), "HOME="+dir, "USERPROFILE="+dir, "APPDATA="+dir, "LOCALAPPDATA="+dir, "OPENCODE_DISABLE_AUTOUPDATE=1", "OPENCODE_DISABLE_MODELS_FETCH=1")
		prepare(cmd)
		b, err := cmd.CombinedOutput()
		if err != nil || len(b) > 65536 {
			return ""
		}
		return string(b)
	}
	t.Version = toolVersion.FindString(help("--version"))
	if t.Version == "" {
		return t, nil
	}
	root := help("--help")
	for _, kind := range []string{"mcp", "plugin"} {
		if t.Agent == "dsh" || t.Agent == "zcode" || !strings.Contains(root, kind) {
			continue
		}
		h := help(kind, "--help")
		if h == root || !strings.Contains(h, " "+kind) {
			continue
		}
		for _, op := range []string{"list", "get", "add", "remove", "enable", "disable", "login", "marketplace", "install"} {
			if regexp.MustCompile("(?m)^[ \\t]+(?:opencode " + kind + " )?" + op + "(?:\\s|$)").MatchString(h) {
				t.Commands = append(t.Commands, kind+" "+op)
			}
		}
	}
	return t, nil
}
