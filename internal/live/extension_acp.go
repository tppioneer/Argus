package live

import (
	"go.yaml.in/yaml/v3"
	"strings"
)

// Only manager declarations. Effective Cordis patches and profile activation
// are evaluated by DSH, not inferred by merging arbitrary YAML.
func dshDeclarations(b []byte) (map[string]any, error) {
	var rows []struct {
		ID     string
		Config struct{ Servers map[string]any }
	}
	if yaml.Unmarshal(b, &rows) != nil {
		return nil, unavailable
	}
	out := map[string]any{}
	for _, r := range rows {
		if r.ID == "mcp-manager" {
			for name, v := range r.Config.Servers {
				out[name] = v
			}
		}
	}
	return map[string]any{"mcpServers": out}, nil
}
func registerAgy(p ToolPlan, r ToolReceipt) string {
	t := p.target
	args := []string{"mcp", "add"}
	if p.Mode == "https" {
		args = append(args, "--type", "http", p.Name, p.Summary)
	} else {
		args = append(args, p.Name, "npx", "-y", p.Summary)
	}
	if configStamp(t.Config) != r.Before {
		return "清单已变化 · 请重新预览"
	}
	if _, e := nativeRun(t.program, t.root, args...); e != nil {
		return "注册待核对 · 请先复查"
	}
	data, e := nativeConfig(t.Config)
	record := nativeMap(nativeMap(data["mcpServers"])[p.Name])
	if e == nil && (p.Mode == "https" && record["serverUrl"] == p.Summary || p.Mode == "npx" && record["command"] == "npx" && string(encode(record["args"])) == string(encode([]string{"-y", p.Summary}))) {
		return "agy 已回读 · ACP 目录及授权待核实"
	}
	return "请在原端执行 agy mcp list 核对"
}
func acpNotice(t ToolTarget) string {
	switch {
	case strings.HasPrefix(t.Agent, "opencode"):
		return "OpenCode · 在目标目录执行 opencode mcp add，先查看 --help。仅在明确支持 --global 时选用户级。mcp list 可能连接远程服务。run 与隔离 ACP 分别核实。"
	case t.Agent == "agy":
		return "Antigravity · agy mcp list 核对 CLI。插件由 agy plugin 管理，Argus ACP 使用独立目录，不能据此判断已加载。"
	default:
		return "DeepSeek Harness · Settings → MCP Manager / Plugins。核对 profiles/acp、web 或 desktop 的实际挂载。修改后重启原端，避免覆盖 servers。"
	}
}
