package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"

	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

// Resolve npm's JavaScript entry directly. Shell shims do not receive arguments.
func dshLayout(p string) bool {
	if !regularProgram(p) {
		return false
	}
	var pkg struct {
		Name string
		Bin  struct{ Dsh string }
	}
	b, e := os.ReadFile(filepath.Join(filepath.Dir(p), "..", "package.json"))
	return e == nil && json.Unmarshal(b, &pkg) == nil && pkg.Name == "@deepseek-ai/dsh" && pkg.Bin.Dsh == "lib/bin.js"
}

func dshCommand(ctx context.Context, path, root string) (*exec.Cmd, error) {
	rows, err := dshProfiles()
	if err != nil {
		return nil, err
	}
	return dshProfileCommand(ctx, path, root, rows)
}

func dshProfileCommand(ctx context.Context, path, root string, rows []object) (*exec.Cmd, error) {
	patch := filepath.Join(root, "argus.yml")
	rows = append(rows, disableDshDelegation()...)
	for _, id := range strings.Fields("plugin-manager tool-plugin-manager remote-access typert-gateway llm-retry tool-bash tool-pwsh tool-jobs tool-fs tool-fs-search agent-instructions skill-filesystem tool-skill upstream-skills tool-todo tool-goal web web-search-deepseek web-deepseek-api web-fetch-http tool-web mcp-resources") {
		rows = append(rows, object{"id": id, "disabled": true})
	}
	if e := os.WriteFile(patch, encode(rows), 0600); e != nil {
		return nil, e
	}
	cmd := agentCommand(ctx, path, "--profile", "acp", "--patch", patch)
	cmd.Dir = root
	cmd.Env = append(isolatedEnv("DSH_", "NODE_OPTIONS=", "NODE_PATH="), "DSH_HOME="+filepath.Join(root, "profile"))
	return cmd, nil
}
func inspectDSH(ctx context.Context, i agent.Installation) agent.Installation {
	i.Version = cliOutput(ctx, i.Path, "--version")
	i.Reason = "无法核验 DSH acp profile，请检查官方发行版和 Node.js"
	dir, e := os.MkdirTemp("", "argus-dsh-")
	if e != nil {
		return i
	}
	defer os.RemoveAll(dir)
	routes, routeErr := dshProfiles()
	if routeErr != nil {
		i.Reason = routeErr.Error()
		return i
	}
	cmd, e := dshProfileCommand(ctx, i.Path, dir, routes)
	if e != nil || i.Version == "" {
		return i
	}
	c, e := startACP(cmd)
	if e != nil {
		return i
	}
	defer c.close()
	h, e := c.initialize()
	if e != nil || h.AgentInfo.Name != "deepseek-harness-acp" || !h.resume() {
		return i
	}
	i.Protocol = "ACP v1 · acp profile"
	i.Tools = "原生权限 · 会话内确认"
	i.Account = "DSH 使用 DEEPSEEK_API_KEY"
	i.Reason = "请在本机为 DSH 配置 DEEPSEEK_API_KEY 后重启 Argus"
	if len(routes) > 0 {
		i.Account = "DSH 使用原生 ACP 模型配置"
	}
	if os.Getenv("DEEPSEEK_API_KEY") == "" && len(routes) == 0 {
		return i
	}
	// The profile patch was audited against this bundle layout.
	if !dshBundles(i.Path) {
		i.Reason = "尚未核验此 DSH 工具清单，仅提供诊断和回看"
		return i
	}
	i.Reason = "未获取 DSH 会话模型，请检查本机配置后重新检测"
	var data acpSession
	if c.call("session/new", object{"cwd": dir, "mcpServers": []object{}}, &data) != nil || data.SessionID == "" {
		return i
	}
	catalog, wire, err := dshOptions(data)
	if err == nil {
		probeACPEfforts(c, data, &catalog, wire)
	}
	if declares(h.AgentCapabilities.SessionCapabilities.Close) {
		if c.call("session/close", object{"sessionId": data.SessionID}, nil) != nil {
			return i
		}
	}
	if err != nil {
		_, current, _ := data.model()
		i.MissingModel = current == "" && ctx.Err() == nil
		return i
	}
	i.DefaultModel, i.Models, i.ModelSource = catalog.DefaultModel, catalog.Models, catalog.ModelSource
	i.Reason = ""
	if h.AgentCapabilities.MCPCapabilities.HTTP {
		i.Tools = "原生权限 · 支持任务工具"
	}
	i.Features = agent.Features{WorkerTools: h.AgentCapabilities.MCPCapabilities.HTTP, ModelSwitch: true, Image: h.AgentCapabilities.PromptCapabilities.Image, Text: true, ReadOnly: true, ProjectRead: true, Propose: true, Apply: true, Verify: true, Resume: true, Queue: true, Stream: true, Interrupt: true}
	applyCapabilities(&i, catalog)
	return i
}

// Gate on the plugin definitions, independently of the CLI version.
func dshBundles(path string) bool {
	base := filepath.Dir(filepath.Dir(filepath.Dir(path)))
	for name, hash := range map[string]string{"dsh-base": "846fdee7e4847b661d906fdd6fc08c0d267bdade2826da06679a91c91ad7e3fb", "dsh-acp-app": "b2191971be86e253c4a53b27aaa5951a36b31721abad4fbd2e06352f2898cfa0"} {
		b, e := os.ReadFile(filepath.Join(base, name, "cordis.patch.yml"))
		if e != nil || digest(b) != hash {
			return false
		}
	}
	return true
}
