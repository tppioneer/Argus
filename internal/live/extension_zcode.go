package live

import (
	"path/filepath"
	"sort"
	"strings"
)

func zCompatibility(t ToolTarget) string { return filepath.Join(t.root, ".agents", "mcp.json") }
func zTools(t ToolTarget, config map[string]any, add func(string, string, string, string, string)) string {
	native := nativeMap(nativeMap(config["mcp"])["servers"])
	compat, e := nativeConfig(zCompatibility(t))
	legacy := nativeMap(compat["mcpServers"])
	hint := ""
	if e != nil {
		hint = "ZCode · 兼容配置未核实"
	}
	if len(legacy) > 0 {
		names := []string{}
		for name := range legacy {
			state := "兼容配置"
			if len(native) > 0 {
				state = "已遮蔽"
			}
			add("mcp", name, ".agents/mcp.json", "兼容目录", state)
			if nativeLabel.MatchString(name) {
				names = append(names, name)
			}
		}
		sort.Strings(names)
		if len(native) > 0 {
			hint = "ZCode · 同层原生服务已遮蔽兼容配置"
		} else {
			hint = "ZCode · 首次添加原生服务会遮蔽整层兼容配置"
		}
		hint += " · " + strings.Join(names, "、")
	}
	for key, v := range nativeMap(nativeMap(config["plugins"])["options"]) {
		state := "原端待核实"
		if nativeMap(v)["enabled"] == false {
			state = "已停用"
		}
		add("plugin", key, "插件选项", "ZCode 插件", state)
	}
	delete(config, "plugins")
	delete(config, "mcpServers")
	delete(config, "mcp_servers")
	config["mcp"] = native
	return hint
}
