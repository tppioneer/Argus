package live

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type ToolRelease struct{ Name, Publisher, Version, Mode, Source, Notice string }
type MarketPage struct {
	Items   []ToolRelease
	Checked int64
	Cached  bool
}

func publicData(path string, limit int64) ([]byte, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 18*time.Second)
	defer cancel()
	req, e := http.NewRequestWithContext(ctx, "GET", path, nil)
	if e != nil {
		return nil, unavailable
	}
	req.Header.Set("User-Agent", "Argus-Desktop")
	client := http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, e := client.Do(req)
	if e != nil {
		return nil, unavailable
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, unavailable
	}
	b, e := io.ReadAll(io.LimitReader(res.Body, limit+1))
	if e != nil || int64(len(b)) > limit {
		return nil, unavailable
	}
	return b, nil
}
func parseMarket(kind string, b []byte) ([]ToolRelease, error) {
	var rows struct {
		Servers []struct {
			Server struct {
				Name, Version string
				Remotes       []struct {
					Type, URL string
					Headers   []any
				}
				Packages []struct {
					RegistryType, Identifier, Version                        string
					EnvironmentVariables, PackageArguments, RuntimeArguments []any
				}
			}
		}
		Skills []struct{ Source, SkillID string }
		Items  []struct {
			Full   string `json:"full_name"`
			Branch string `json:"default_branch"`
		}
	}
	if json.Unmarshal(b, &rows) != nil {
		return nil, unavailable
	}
	out := []ToolRelease{}
	for _, v := range rows.Servers {
		a := v.Server
		name := strings.Split(a.Name, "/")
		for _, r := range a.Remotes {
			if r.Type != "streamable-http" || !cleanEndpoint(r.URL) || strings.Contains(r.URL, "{") {
				continue
			}
			notice := "远程服务 · 授权要求请核对原端"
			if len(r.Headers) > 0 {
				notice = "需要额外请求头 · 请转原端配置"
			}
			out = append(out, ToolRelease{a.Name, name[0], a.Version, "https", r.URL, notice})
		}
		for _, r := range a.Packages {
			pkg := r.Identifier + "@" + r.Version
			if r.RegistryType == "npm" && fixedPackage.MatchString(pkg) {
				notice := "npm 依赖和脚本未经审查，运行第三方代码"
				if len(r.EnvironmentVariables)+len(r.PackageArguments)+len(r.RuntimeArguments) > 0 {
					notice += " · 额外参数请转原端配置"
				}
				out = append(out, ToolRelease{a.Name, name[0], r.Version, "npx", pkg, notice})
			}
		}
	}
	for _, v := range rows.Skills {
		if nativeLabel.MatchString(v.Source) && toolName.MatchString(v.SkillID) {
			out = append(out, ToolRelease{v.SkillID, v.Source, "预览时固定提交", "github", v.Source + "#" + v.SkillID, "社区技能 · 核对目录、脚本和依赖"})
		}
	}
	for _, v := range rows.Items {
		if nativeLabel.MatchString(v.Full) {
			out = append(out, ToolRelease{v.Full, strings.Split(v.Full, "/")[0], v.Branch, "github", v.Full, "请指定包含 SKILL.md 的子目录，预览时固定提交"})
		}
	}
	return out, nil
}
func (s *Service) SearchToolSources(market, q, target, project string) (MarketPage, error) {
	q = strings.TrimSpace(q)
	page := MarketPage{Items: []ToolRelease{}, Checked: time.Now().Unix()}
	if market == "native" {
		t, e := s.toolTarget(project, target)
		if e != nil {
			return page, e
		}
		if t.Agent == "codex" && t.Scope == "user" {
			checked, err := s.CheckToolTarget(project, target)
			if err == nil && checked.has("plugin list") {
				rows, err := pluginList(t, true)
				if err != nil {
					return page, err
				}
				for _, item := range rows {
					if !toolName.MatchString(item.Name) || !toolName.MatchString(item.MarketplaceName) || !strings.Contains(strings.ToLower(item.Name), strings.ToLower(q)) {
						continue
					}
					mode := "plugin"
					if item.Installed {
						mode = "installed"
					}
					page.Items = append(page.Items, ToolRelease{item.Name, item.MarketplaceName, item.Version, mode, item.MarketplaceName, "插件及附带能力 · " + item.InstallPolicy})
				}
				return page, nil
			}
		}
		for _, v := range toolCatalog([]ToolTarget{t}).Items {
			if v.Kind == "plugin" && strings.Contains(strings.ToLower(v.Name), strings.ToLower(q)) {
				page.Items = append(page.Items, ToolRelease{v.Name, t.Agent, "本机", "plugin", v.Name, v.State + " · 插件、钩子和授权由原端核实"})
			}
		}
		return page, nil
	}
	if len(q) < 2 || len(q) > 96 || !nativeLabel.MatchString(q) {
		return page, unavailable
	}
	base := map[string]string{"mcp": "https://registry.modelcontextprotocol.io/v0.1/servers?search=", "skill": "https://skills.sh/api/search?q=", "github": "https://api.github.com/search/repositories?per_page=10&q="}[market]
	if base == "" {
		return page, unavailable
	}
	path := base + url.QueryEscape(q)
	if market != "github" {
		path += "&limit=10"
	}
	b, e := publicData(path, 3<<20)
	if e == nil {
		page.Items, e = parseMarket(market, b)
	}
	x := &s.extensions
	x.mu.Lock()
	defer x.mu.Unlock()
	key := digest([]byte(path))
	if e != nil {
		if old, ok := x.market[key]; ok && page.Checked-old.Checked < 3600 {
			old.Cached = true
			return old, nil
		}
		return page, errors.New("市场暂时不可用")
	}
	if x.market == nil || len(x.market) >= 32 {
		x.market = map[string]MarketPage{}
	}
	x.market[key] = page
	return page, nil
}
