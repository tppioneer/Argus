package live

import (
	"encoding/json"
	"github.com/pelletier/go-toml/v2"
	"github.com/tidwall/jsonc"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
)

type NativeItem struct {
	TargetID, Kind, Name, Detail, Provider, State string
	ID, Group                                     string
	path                                          string
}
type NativeCatalog struct {
	Targets  []ToolTarget
	Items    []NativeItem
	Warnings []string
	Revision string
	Checked  int64
}

var nativeLabel = regexp.MustCompile(`^[\pL\pN_./@ +:-]{1,120}$`)

func readNativeFile(path string) ([]byte, error) {
	f, e := os.Open(path)
	if e != nil {
		return nil, e
	}
	defer f.Close()
	fi, e := f.Stat()
	if e != nil || !fi.Mode().IsRegular() || fi.Size() > 4<<20 {
		return nil, unavailable
	}
	return io.ReadAll(io.LimitReader(f, 4<<20))
}
func nativeConfig(path string) (map[string]any, error) {
	b, e := readNativeFile(path)
	if os.IsNotExist(e) {
		return map[string]any{}, nil
	}
	if e != nil {
		return nil, e
	}
	var data map[string]any
	switch filepath.Ext(path) {
	case ".yml":
		return dshDeclarations(b)
	case ".toml":
		e = toml.Unmarshal(b, &data)
	case ".json", ".jsonc":
		e = json.Unmarshal(jsonc.ToJSON(b), &data)
	default:
		return nil, unavailable
	}
	if data == nil {
		return nil, unavailable
	}
	return data, e
}
func nativeMap(v any) map[string]any { m, _ := v.(map[string]any); return m }
func toolCatalog(targets []ToolTarget) NativeCatalog {
	c := NativeCatalog{Targets: targets, Items: []NativeItem{}, Warnings: []string{}, Checked: time.Now().Unix()}
	for _, t := range targets {
		path := t.Config
		add := func(kind, name, detail, provider, state string) {
			if nativeLabel.MatchString(name) && !strings.Contains(name, "://") {
				src := path
				if provider == "兼容目录" {
					src = zCompatibility(t)
				}
				id := digest(encode([]string{t.ID, kind, src, name, provider}))
				item := NativeItem{TargetID: t.ID, Kind: kind, Name: name, Detail: detail, Provider: provider, State: state, ID: id, Group: id, path: src}
				if kind == "skill" {
					item.Group = skillGroup(src, name)
				}
				c.Items = append(c.Items, item)
			}
		}
		paths := []string{t.Config}
		if strings.HasPrefix(t.Agent, "opencode") && strings.HasSuffix(t.Config, ".json") {
			paths = append(paths, t.Config+"c")
		}
		if t.Agent == "dsh" {
			if t.Scope == "project" {
				paths = nil
			} else {
				for _, profile := range []string{"web", "desktop"} {
					paths = append(paths, filepath.Join(filepath.Dir(filepath.Dir(t.Config)), profile, "cordis.patch.yml"))
				}
			}
		}
		for _, p := range paths {
			path = p
			m, err := nativeConfig(p)
			if err != nil {
				c.Warnings = append(c.Warnings, t.Agent+" · 请在原端核对配置")
				continue
			}
			if t.Agent == "zcode" {
				if hint := zTools(t, m, add); hint != "" {
					c.Warnings = append(c.Warnings, hint)
				}
			}
			for _, key := range []string{"mcp_servers", "mcpServers", "mcp"} {
				for name, item := range nativeMap(m[key]) {
					obj := nativeMap(item)
					state, detail := "已配置", "本地 · stdio"
					if obj["url"] != nil || obj["serverUrl"] != nil || obj["type"] == "remote" {
						detail = "远程 · HTTP"
					}
					if obj["enabled"] == false || obj["disabled"] == true {
						state = "已停用"
					}
					provider := "原生配置"
					if t.Agent == "dsh" {
						provider = "声明 · " + filepath.Base(filepath.Dir(p))
						state = "profile 待核实"
					}
					before := len(c.Items)
					add("mcp", name, detail, provider, state)
					if len(c.Items) > before {
						c.Items[before].Group = mcpGroup(name, obj, c.Items[before].ID)
						if host := mcpOrigin(obj); host != "" {
							c.Items[before].Detail = "远程 · " + host
						}
					}
				}
			}
			for name, item := range nativeMap(m["plugins"]) {
				state := "已配置"
				if nativeMap(item)["enabled"] == false {
					state = "已停用"
				}
				add("plugin", name, "原生插件", "原生配置", state)
			}
			list, _ := m["plugin"].([]any)
			for _, v := range list {
				if name, ok := v.(string); ok {
					add("plugin", name, "插件声明", "原生配置", "已配置")
				}
			}
		}
		roots := []string{t.Skills}
		if t.Shared != t.Skills {
			roots = append(roots, t.Shared)
		}
		for _, root := range roots {
			dirs, err := os.ReadDir(root)
			if err != nil && !os.IsNotExist(err) {
				c.Warnings = append(c.Warnings, t.Agent+" · 技能目录不可读")
			}
			for _, d := range dirs {
				if d.IsDir() && !strings.HasPrefix(d.Name(), ".") {
					if fi, err := os.Stat(filepath.Join(root, d.Name(), "SKILL.md")); err == nil && fi.Mode().IsRegular() {
						provider := "原生目录"
						if root == t.Shared {
							provider = "共享目录"
						}
						path = filepath.Join(root, d.Name())
						add("skill", d.Name(), "SKILL.md", provider, "已发现")
					}
				}
			}
		}
	}
	sort.Slice(c.Items, func(i, j int) bool { return c.Items[i].Name < c.Items[j].Name })
	c.Revision = digest(encode(c.Items))
	return c
}
func (s *Service) ReadNativeCatalog(project string) (NativeCatalog, error) {
	targets, e := s.ListToolTargets(project)
	if e != nil {
		return NativeCatalog{}, e
	}
	return toolCatalog(targets), nil
}
