package live

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"regexp"
	"slices"
	"sort"
	"strings"
	"time"

	"argus.local/desktop/internal/agent"
)

// A grant references a native definition. Never accept a transport, credential,
// command or executable from a grant, including when replayed from SQLite.
type BotTool struct{ Server, Name, Source string }
type BotToolDefinition struct{ Name, Title, Description string }
type BotToolService struct {
	Server, Source, Scope, Transport, Issue string
	Tools                                   []BotToolDefinition
}
type botSource struct {
	BotToolService
	config map[string]any
}

var toolID = regexp.MustCompile(`^[a-zA-Z0-9_.-]{1,128}$`)
var toolChanged = errors.New("主控工具配置已变化，请重新选择工具")

func (b ProjectBot) hostID() string {
	if b.HostAgent == "" {
		return "codex"
	}
	return b.HostAgent
}

func toolStrings(v any) []string { var out []string; _ = json.Unmarshal(encode(v), &out); return out }
func (b botSource) permits(tool string) bool {
	if !toolID.MatchString(tool) {
		return false
	}
	for _, k := range []string{"enabled_tools", "enabledTools", "includeTools"} {
		if v, ok := b.config[k]; ok && !slices.Contains(toolStrings(v), tool) {
			return false
		}
	}
	for _, k := range []string{"disabled_tools", "disabledTools", "excludeTools"} {
		if slices.Contains(toolStrings(b.config[k]), tool) {
			return false
		}
	}
	return true
}
func botSourcesFor(t ToolTarget) map[string]botSource {
	out := map[string]botSource{}
	path := t.Config
	if strings.HasPrefix(t.Agent, "opencode") && !regularProgram(path) && regularProgram(path+"c") {
		path += "c"
	}
	config, e := nativeConfig(path)
	if e != nil {
		return out
	}
	servers := nativeMap(config["mcpServers"])
	switch t.Agent {
	case "codex":
		servers = nativeMap(config["mcp_servers"])
	case "zcode":
		servers = nativeMap(nativeMap(config["mcp"])["servers"])
		if len(servers) == 0 {
			path = zCompatibility(t)
			fallback, _ := nativeConfig(path)
			servers = nativeMap(fallback["mcpServers"])
		}
	case "opencode-acp", "opencode":
		servers = nativeMap(config["mcp"])
		if nested := nativeMap(servers["servers"]); nested != nil {
			servers = nested
		}
	}
	for name, x := range servers {
		cfg := nativeMap(x)
		if !toolID.MatchString(name) || name == "argus" || cfg == nil || cfg["enabled"] == false || cfg["disabled"] == true {
			continue
		}
		typ := "stdio"
		if cfg["url"] != nil || cfg["serverUrl"] != nil {
			typ = "HTTP"
		}
		// Rebinding even an identically named service requires explicit selection.
		identity := digest(encode([]any{t.Agent, path, name, cfg["type"], cfg["command"], cfg["args"], cfg["cwd"], cfg["url"], cfg["serverUrl"]}))
		out[name] = botSource{BotToolService: BotToolService{Server: name, Scope: t.Scope, Transport: typ, Source: identity, Tools: []BotToolDefinition{}}, config: cfg}
	}
	return out
}
func sourcesForBot(b ProjectBot) map[string]botSource {
	home, e := os.UserHomeDir()
	if e != nil {
		return nil
	}
	return botSourcesFor(nativeTarget(agent.Installation{Agent: b.hostID(), Path: b.Program}, home, ""))
}

func (b ProjectBot) allowed() (map[string][]string, error) {
	out := map[string][]string{}
	if len(b.Tools) == 0 {
		return out, nil
	}
	src := sourcesForBot(b)
	for _, g := range b.Tools {
		v, ok := src[g.Server]
		if !ok || v.Source != g.Source || !v.permits(g.Name) || slices.Contains(out[g.Server], g.Name) {
			return nil, toolChanged
		}
		out[g.Server] = append(out[g.Server], g.Name)
	}
	return out, nil
}

// Empty server returns only metadata. Only a user-initiated refresh connects
// a server. Never start processes from arbitrary project configuration.
func (s *Service) BotToolCatalog(project, id, program, server string) ([]BotToolService, error) {
	if s.catalog == nil {
		return nil, unavailable
	}
	targets, e := s.ListToolTargets("")
	if e != nil {
		return nil, e
	}
	if project != "" {
		s.mu.Lock()
		_, e = s.botProject(project)
		s.mu.Unlock()
		if e != nil {
			return nil, e
		}
	}
	var t ToolTarget
	for _, v := range targets {
		if v.Agent == id && (program == "" || v.ID == program || sameHostProgram(v.program, program)) {
			t = v
			break
		}
	}
	if t.ID == "" {
		return nil, stale
	}
	src := botSourcesFor(t)
	out := []BotToolService{}
	for k, v := range src {
		if server != "" && server != k {
			continue
		}
		if server != "" {
			ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
			defer cancel()
			var tools map[string]object
			if t.Agent == "codex" {
				info, err := s.InspectAgent(id, t.program, false)
				if err != nil || !info.Usable() {
					return nil, unavailable
				}
				tools = codexToolList(ctx, t.program, k)
			} else {
				p, err := connectBotSource(ctx, v)
				if err == nil {
					defer p.close()
					tools = p.tools
				}
			}
			if tools == nil {
				v.Issue = "未能获取清单，请检查原生连接与登录"
			}
			for n, spec := range tools {
				if !v.permits(n) {
					continue
				}
				title, _ := spec["title"].(string)
				desc, _ := spec["description"].(string)
				v.Tools = append(v.Tools, BotToolDefinition{n, shortToolText(title, 72), shortToolText(desc, 360)})
			}
			sort.Slice(v.Tools, func(i, j int) bool { return v.Tools[i].Name < v.Tools[j].Name })
		}
		out = append(out, v.BotToolService)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Server < out[j].Server })
	return out, nil
}
func shortToolText(v string, n int) string {
	r := []rune(strings.Join(strings.Fields(v), " "))
	if len(r) > n {
		return string(r[:n]) + "…"
	}
	return string(r)
}
func codexToolList(ctx context.Context, path, name string) map[string]object {
	dir, e := os.MkdirTemp("", "argus-inventory-")
	if e != nil {
		return nil
	}
	defer os.RemoveAll(dir)
	var tools map[string]object
	withCodex(ctx, path, dir, func(_ result, call codexRPC) {
		var cfg struct {
			Config struct {
				Servers map[string]struct{} `json:"mcp_servers"`
			}
		}
		if !call(uid(), "config/read", object{"cwd": dir}, &cfg) {
			return
		}
		if _, ok := cfg.Config.Servers[name]; !ok {
			return
		}
		overrides := object{}
		for n := range cfg.Config.Servers {
			if n != name {
				overrides[n] = object{"enabled": false}
			}
		}
		var start struct{ Thread struct{ ID string } }
		if !call(uid(), "thread/start", object{"cwd": dir, "ephemeral": true, "sandbox": "read-only", "approvalPolicy": "never", "config": object{"mcp_servers": overrides}}, &start) || start.Thread.ID == "" {
			return
		}
		for ctx.Err() == nil {
			args := object{"threadId": start.Thread.ID, "limit": 50, "detail": "toolsAndAuthOnly"}
			for {
				var page struct {
					Data []struct {
						Name, RuntimeStatus string
						Tools               map[string]object
					}
					NextCursor string
				}
				if !call(uid(), "mcpServerStatus/list", args, &page) {
					return
				}
				for _, r := range page.Data {
					if r.Name == name {
						switch r.RuntimeStatus {
						case "connected":
							tools = r.Tools
							return
						case "failed", "disabled":
							return
						}
					}
				}
				if page.NextCursor == "" {
					break
				}
				args["cursor"] = page.NextCursor
			}
			time.Sleep(200 * time.Millisecond)
		}
	})
	return tools
}

func (s *Service) SaveBotTools(id string, revision int, tools []BotTool) (ProjectBot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return ProjectBot{}, unavailable
	}
	b, e := s.bot(id)
	if e != nil || revision != b.Revision {
		return ProjectBot{}, stale
	}
	b.Tools = tools
	b.ToolRevision++
	b.Revision++
	b.Host.MCP = ""
	if _, e = b.allowed(); e != nil {
		return ProjectBot{}, e
	}
	if len(encode(b)) > 64000 {
		return ProjectBot{}, unavailable
	}
	// A stopped runtime cannot be re-used by a subsequent submit. Keep the
	// UI on the old revision until the active process has acknowledged exit.
	var stop []<-chan struct{}
	for _, a := range s.sessions {
		if m := a.coordinator; m != nil && m.bot == id && m.report == nil {
			m.ready.Store(false)
			if a.link != nil {
				a.link.cancel()
			} else if a.checkCancel != nil {
				a.checkCancel()
			}
			stop = append(stop, m.done)
		}
	}
	if len(stop) > 0 {
		s.mu.Unlock()
		timer := time.NewTimer(10 * time.Second)
		defer timer.Stop()
		for _, done := range stop {
			select {
			case <-done:
			case <-timer.C:
				s.mu.Lock()
				return ProjectBot{}, errors.New("主控正在停止，请稍后重新保存")
			}
		}
		s.mu.Lock()
		if s.closed || s.broken {
			return ProjectBot{}, unavailable
		}
		for _, a := range s.sessions {
			if m := a.coordinator; m != nil && m.bot == id && m.report == nil {
				return ProjectBot{}, stale
			}
		}
	}
	res, e := s.db.Exec("UPDATE project_bots SET revision=?,data=? WHERE id=? AND revision=?", b.Revision, string(encode(b)), id, revision)
	if e != nil {
		return ProjectBot{}, unavailable
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return ProjectBot{}, stale
	}
	_ = s.db.QueryRow("SELECT board FROM bot_boards WHERE bot=?", id).Scan(&b.BoardID)
	return b, nil
}

func (m *coordinator) logTool(server, name, status string) {
	if !slices.Contains(m.allowed[server], name) {
		return
	}
	switch status {
	case "completed", "success":
		status = "成功"
	case "failed", "error":
		status = "失败"
	default:
		status = "已结束"
	}
	_, _ = m.host.db.Exec("INSERT INTO bot_messages(id,conversation,kind,body,ref) VALUES(?,?,'activity',?,?)", uid(), m.conversation, server+" · "+name+" · "+status, "mcp-tool/"+m.run)
}

// samePath is intentionally directory-only on Windows. Host bindings refer to
// files, including the native executable behind an installation alias.
func sameHostProgram(p, q string) bool {
	if !localPath(p) || !localPath(q) {
		return false
	}
	x, ex := os.Stat(p)
	y, ey := os.Stat(q)
	return ex == nil && ey == nil && x.Mode().IsRegular() && y.Mode().IsRegular() && os.SameFile(x, y)
}
