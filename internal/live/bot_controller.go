package live

import (
	"context"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"argus.local/desktop/internal/agent"
)

// Role eligibility is independent of a successful protocol handshake.
// Actual controller admission still requires the installation tool evidence.
type botProvider struct {
	worker, changes, contractChanges bool
	controller                       func(string) bool
	launch                           func(context.Context, *nativeTurn, []string) (*exec.Cmd, error)
	restrict                         func(*exec.Cmd, *nativeTurn) error
}

func hostSupported(string) bool          { return true }
func agyHostVersion(version string) bool { return strings.HasPrefix(version, "1.6.") }
func zHostVersion(version string) bool   { return zWorkerSupported(version, true) || version == "0.18.4" }
func controllerSupported(id, version string) bool {
	check := channelFor(id).bot.controller
	return check != nil && check(version)
}
func (s *Service) BotHosts() ([]agent.Installation, error) {
	agents, e := s.conversationPrograms(func(id string) bool { return channelFor(id).bot.controller != nil })
	return slices.DeleteFunc(agents, func(i agent.Installation) bool {
		return !controllerSupported(i.Agent, i.Version) || !i.Features.WorkerTools
	}), e
}

type toolRoute struct {
	peer  *botPeer
	grant BotTool
}

func (m *coordinator) server() object {
	return object{"type": "http", "name": "argus", "url": m.url, "headers": []object{{"name": "Authorization", "value": "Bearer " + m.token}}}
}

func (n *nativeTurn) runController(ctx context.Context, speak func() (string, error)) (string, error) {
	m := n.controller
	if m == nil {
		return speak()
	}
	if !controllerSupported(n.agent, n.version) {
		return "", unavailable
	}
	root, e := os.MkdirTemp("", "argus-host-")
	if e != nil {
		return "", e
	}
	defer os.RemoveAll(root)
	n.root, n.cwd = root, root
	defer func() {
		for _, peer := range m.peers {
			peer.close()
		}
	}()
	if m.analysis {
		return speak()
	}
	child, stop := context.WithCancel(ctx)
	closeTools, e := m.listen(child, nil)
	if e != nil {
		stop()
		return "", e
	}
	defer closeTools()
	defer stop()
	return speak()
}

// Resolve and pin the upstream once. Never expose a general proxy method or
// relay the upstream's resources, prompts, annotations or instructions.
func (m *coordinator) mount(ctx context.Context) error {
	if len(m.allowed) == 0 {
		return nil
	}
	sources := sourcesForBot(m.owner)
	m.routes = map[string]toolRoute{}
	for server, names := range m.allowed {
		src, ok := sources[server]
		if !ok {
			return toolChanged
		}
		for _, name := range names {
			if !slices.Contains(m.owner.Tools, BotTool{server, name, src.Source}) || !src.permits(name) {
				return toolChanged
			}
		}
		load, stop := context.WithCancel(ctx)
		timer := time.AfterFunc(25*time.Second, stop)
		p, e := connectBotSource(load, src)
		timer.Stop()
		if e != nil {
			stop()
			return e
		}
		m.peers = append(m.peers, p)
		for _, name := range names {
			spec := p.tools[name]
			if spec == nil || spec["inputSchema"] == nil {
				return toolChanged
			}
			alias := "ext_" + digest(encode([]string{server, name}))[:12] + "_" + strings.NewReplacer(".", "_", "-", "_").Replace(name[:min(26, len(name))])
			if m.tools[alias] != nil {
				return toolChanged
			}
			desc, _ := spec["description"].(string)
			m.tools[alias] = object{"name": alias, "description": server + " / " + name + " · " + shortToolText(desc, 400), "inputSchema": spec["inputSchema"]}
			m.routes[alias] = toolRoute{p, BotTool{server, name, src.Source}}
		}
	}
	return nil
}
func (m *coordinator) forward(route toolRoute, args json.RawMessage) (object, error) {
	g := route.grant
	s := m.host
	s.mu.Lock()
	a := s.sessions[m.run]
	current := !s.closed && !s.broken && a != nil && a.coordinator == m && a.ExecutionID != "" && a.Discussion == m.conversation && a.ProjectID == m.project
	s.mu.Unlock()
	if !current || !m.ready.Load() || !slices.Contains(m.allowed[g.Server], g.Name) || sourcesForBot(m.owner)[g.Server].Source != g.Source {
		return nil, stale
	}
	var result object
	err := route.peer.call("tools/call", object{"name": g.Name, "arguments": args}, &result)
	if err != nil || result == nil || result["isError"] == true {
		m.logTool(g.Server, g.Name, "error")
		return nil, unavailable
	}
	m.logTool(g.Server, g.Name, "completed")
	return object{"content": result["content"], "structuredContent": result["structuredContent"]}, nil
}

func (m *coordinator) command(ctx context.Context, n *nativeTurn) (*exec.Cmd, error) {
	names := make([]string, 0, len(m.tools))
	for name := range m.tools {
		names = append(names, name)
	}
	slices.Sort(names)
	launch := channelFor(n.agent).bot.launch
	if launch == nil {
		return nil, unavailable
	}
	return launch(ctx, n, names)
}
func openController(ctx context.Context, n *nativeTurn, names []string) (*exec.Cmd, error) {
	if err := prepareOpenHost(n); err != nil {
		return nil, err
	}
	return openPolicyCommand(ctx, n.program, n.root, n.version, false, names...)
}
func dshController(ctx context.Context, n *nativeTurn, _ []string) (*exec.Cmd, error) {
	return dshCommand(ctx, n.program, n.root)
}
func agyController(ctx context.Context, n *nativeTurn, names []string) (*exec.Cmd, error) {
	// Fresh custom main agent: no terminal, edit, browser or subagents.
	dir := filepath.Join(n.root, ".agents", "agents")
	if e := os.MkdirAll(dir, 0700); e != nil {
		return nil, e
	}
	body := "---\nname: argus-host\ndescription: Argus coordinator\nmainAgent: true\nsubagent: false\ntools:\n"
	if n.controller != nil && n.controller.analysis {
		body = strings.TrimSuffix(body, "\n") + " []\n"
	}
	for _, name := range names {
		body += "  - mcp_argus_" + name + "\n"
	}
	body += "---\nCoordinate only using Argus. Delegate engineering work."
	if e := os.WriteFile(filepath.Join(dir, "argus-host.md"), []byte(body), 0600); e != nil {
		return nil, e
	}
	cmd := agentCommand(ctx, n.program, "acp", "--sandbox", "--process-per-session", "--include-default-customizations=false", "--agent", "argus-host", "--app-data-dir", "argus-host-"+uid())
	return cmd, nil
}
