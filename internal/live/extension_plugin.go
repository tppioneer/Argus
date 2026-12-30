package live

import (
	"encoding/json"
	"path/filepath"
	"strings"
)

type pluginEntry struct {
	PluginID, Name, MarketplaceName, Version, InstallPolicy string
	Installed, Enabled                                      bool
	Source                                                  struct{ Source, Path string }
}

func pluginList(t ToolTarget, available bool) ([]pluginEntry, error) {
	args := []string{"plugin", "list", "--json"}
	if available {
		args = append(args, "--available")
	}
	b, e := nativeRun(t.program, t.root, args...)
	var data struct{ Installed, Available []pluginEntry }
	if e != nil || json.Unmarshal(b, &data) != nil {
		return nil, unavailable
	}
	return append(data.Installed, data.Available...), nil
}
func pluginPlan(p ToolPlan) (ToolPlan, error) {
	r, t := p.request, p.target
	if !toolName.MatchString(r.Name) || r.Action != "install" {
		return p, unavailable
	}
	p.Notice += "。市场授权、插件安装和启用分别确认。插件可能贡献工具、技能、脚本及钩子，安装前请审查来源。"
	p.Summary = r.Name
	p.Revision = digest(encode([]string{t.ID, configStamp(t.Config), digest(encode(r))}))
	if t.Agent != "codex" || t.Scope != "user" || !t.has("plugin add") || !t.has("plugin list") {
		return p, nil
	}
	config, e := nativeConfig(t.Config)
	if e != nil {
		return p, reviewAgain
	}
	switch r.Mode {
	case "marketplace":
		if !t.has("plugin marketplace") || !localPath(r.Source) || nativeMap(config["marketplaces"])[r.Name] != nil {
			return p, reviewAgain
		}
		path := filepath.Join(r.Source, ".agents", "plugins", "marketplace.json")
		m, e := nativeConfig(path)
		if e != nil || m["name"] != r.Name {
			return p, reviewAgain
		}
		p.Summary = "仅添加本机市场 · " + r.Source
		p.Revision = digest(encode([]string{p.Revision, physical(path), configStamp(path)}))
		p.Route = "Codex 添加市场"
		return p, nil
	case "plugin":
		if !toolName.MatchString(r.Source) {
			return p, unavailable
		}
		id := r.Name + "@" + r.Source
		if nativeMap(config["plugins"])[id] != nil {
			return p, reviewAgain
		}
		list, e := pluginList(t, true)
		if e != nil {
			return p, e
		}
		for _, item := range list {
			if item.PluginID != id || item.Installed || item.InstallPolicy != "AVAILABLE" {
				continue
			}
			p.Summary = id + " · " + item.Version
			if item.Source.Source != "local" || !localPath(item.Source.Path) {
				return p, nil
			}
			path := filepath.Join(item.Source.Path, ".codex-plugin", "plugin.json")
			m, e := nativeConfig(path)
			if e != nil || m["name"] != r.Name || m["version"] != item.Version {
				return p, reviewAgain
			}
			for _, field := range []string{"hooks", "skills", "mcpServers", "apps", "commands"} {
				if m[field] != nil {
					p.Notice += " · " + field
				}
			}
			p.Route = "Codex 安装并启用插件"
			files, _, e := readSkill(ToolRequest{Mode: "folder", Source: item.Source.Path, Kind: "plugin"})
			if e != nil {
				return p, e
			}
			p.Revision = digest(encode([]string{p.Revision, id, item.Version, physical(path), files.stamp()}))
			return p, nil
		}
	}
	return p, reviewAgain
}
func installPlugin(p ToolPlan) string {
	t := p.target
	fallback := "请在原端复查插件与市场"
	if p.Mode == "marketplace" {
		if _, e := nativeRun(t.program, t.root, "plugin", "marketplace", "add", p.request.Source, "--json"); e != nil {
			return fallback
		}
		m, e := nativeConfig(t.Config)
		if e == nil && nativeMap(m["marketplaces"])[p.Name] != nil {
			return "市场已登记 · 尚未安装插件"
		}
		return fallback
	}
	id := p.Name + "@" + p.request.Source
	if _, e := nativeRun(t.program, t.root, "plugin", "add", id); e != nil {
		return fallback
	}
	rows, e := pluginList(t, false)
	if e != nil {
		return fallback
	}
	for _, row := range rows {
		if row.PluginID == id && row.Installed && strings.HasSuffix(p.Summary, " · "+row.Version) {
			if row.Enabled {
				return "已安装并启用 · 会话贡献待复查"
			}
			return "已安装 · 未启用"
		}
	}
	return fallback
}
