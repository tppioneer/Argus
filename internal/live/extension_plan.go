package live

import (
	"encoding/json"
	"errors"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

type extensionState struct {
	mu     sync.Mutex
	plans  map[string]ToolPlan
	copies map[string]copyTicket
	market map[string]MarketPage
}
type ToolRequest struct{ Previous, Project, Target, Action, Kind, Name, Source, Mode string }
type ToolPlan struct {
	assisted                                                                    bool
	ID, Revision, Name, Kind, Action, Mode, Summary, Destination, Route, Notice string
	Expires                                                                     int64
	request                                                                     ToolRequest
	target                                                                      ToolTarget
}
type ToolReceipt struct {
	Owned                                                          bool
	Backup                                                         string
	ID, Target, Project, Name, Kind, Action, Status, Before, After string
	Checked                                                        int64
}

var toolName = regexp.MustCompile(`^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,63}$`)
var fixedPackage = regexp.MustCompile(`^(?:@[a-z0-9-]+/)?[a-z0-9][a-z0-9._-]*@[0-9]+\.[0-9]+\.[0-9]+(?:-[a-zA-Z0-9.-]+)?$`)
var reviewAgain = errors.New("来源或原生清单已变化，请重新预览")

func configStamp(path string) string {
	b, e := readNativeFile(path)
	if os.IsNotExist(e) {
		return "new"
	}
	if e != nil {
		return "unreadable"
	}
	return digest(b)
}
func physical(path string) string {
	if real, e := filepath.EvalSymlinks(path); e == nil {
		return real
	}
	if d := filepath.Dir(path); d != path {
		return filepath.Join(physical(d), filepath.Base(path))
	}
	return path
}
func cleanEndpoint(value string) bool {
	u, e := url.Parse(value)
	return e == nil && u.Scheme == "https" && u.Hostname() != "" && u.User == nil && u.RawQuery == "" && u.Fragment == "" && len(value) <= 512
}
func planNative(t ToolTarget, r ToolRequest) (ToolPlan, error) {
	p := ToolPlan{ID: uid(), Name: r.Name, Kind: r.Kind, Mode: r.Mode, Action: r.Action, Expires: time.Now().Add(10 * time.Minute).Unix(), target: t, request: r, Destination: physical(t.Config), Route: "原端引导", Notice: t.Guide}
	if r.Kind == "plugin" {
		return pluginPlan(p)
	}
	if r.Kind == "skill" && r.Action == "install" {
		return skillPlan(p)
	}
	if !toolName.MatchString(r.Name) || r.Kind != "mcp" || r.Action != "install" {
		return p, errors.New("请核对名称和操作")
	}
	src := strings.TrimSpace(r.Source)
	switch r.Mode {
	case "https":
		if !cleanEndpoint(src) {
			return p, errors.New("请提供不含凭据和查询参数的 HTTPS 服务地址")
		}
		p.Summary = src
	case "npx", "npm":
		if !fixedPackage.MatchString(src) || len(src) > 160 {
			return p, errors.New("请固定 npm 软件包版本，例如 package@1.2.3")
		}
		p.Summary = src
		p.Notice += "。软件包会执行第三方代码，请核实来源"
	default:
		return p, unavailable
	}
	for _, item := range toolCatalog([]ToolTarget{t}).Items {
		if item.Kind == r.Kind && strings.EqualFold(item.Name, r.Name) {
			return p, errors.New("原端已存在同名对象，请先核对")
		}
	}
	if t.Agent == "codex" && t.Scope == "user" && t.has("mcp add") && t.has("mcp get") && p.Destination == t.Config {
		if _, e := nativeConfig(t.Config); e != nil {
			return p, reviewAgain
		}
		p.Route = "Codex CLI " + t.Version
		p.Notice += "。原生注册会持久化。需要登录时请单独执行 codex mcp login " + r.Name
		if r.Mode == "npm" {
			p.Notice += "。先在配置目录的 mcp-packages 下预装，禁用安装脚本，再注册 node 入口。"
		}
	}
	if t.Agent == "agy" && t.Scope == "user" && t.has("mcp add") && t.has("mcp list") && p.Destination == t.Config && p.Mode != "npm" {
		if _, e := nativeConfig(t.Config); e != nil {
			return p, reviewAgain
		}
		p.Route = "agy CLI " + t.Version
	}
	stamp := configStamp(t.Config)
	if stamp == "unreadable" {
		return p, reviewAgain
	}
	if t.Agent == "zcode" {
		stamp += configStamp(zCompatibility(t))
		for _, hint := range toolCatalog([]ToolTarget{t}).Warnings {
			p.Notice += "。" + hint
		}
	}
	p.Revision = digest(encode([]string{t.ID, p.Destination, stamp, digest(encode(r))}))
	return p, nil
}
func (s *Service) PreviewNativeChange(r ToolRequest) (ToolPlan, error) {
	r, e := parseToolInput(r)
	if e != nil {
		return ToolPlan{}, e
	}
	t, e := s.toolTarget(r.Project, r.Target)
	if e != nil {
		return ToolPlan{}, e
	}
	if (t.Agent == "codex" || t.Agent == "agy") && t.Scope == "user" {
		t, e = s.CheckToolTarget(r.Project, t.ID)
		if e != nil {
			return ToolPlan{}, e
		}
	}
	p, e := s.prepareChange(t, r)
	if e != nil {
		return ToolPlan{}, e
	}
	x := &s.extensions
	x.mu.Lock()
	defer x.mu.Unlock()
	if x.plans == nil {
		x.plans = map[string]ToolPlan{}
	}
	for id, old := range x.plans {
		if old.Expires <= time.Now().Unix() {
			delete(x.plans, id)
		}
	}
	if len(x.plans) >= 128 {
		return ToolPlan{}, unavailable
	}
	x.plans[p.ID] = p
	return p, nil
}

const extensionSchema = `CREATE TABLE IF NOT EXISTS native_operations(id TEXT PRIMARY KEY, target TEXT NOT NULL, data TEXT NOT NULL)`

func (s *Service) saveToolReceipt(r ToolReceipt) error {
	if _, e := s.db.Exec(extensionSchema); e != nil {
		return unavailable
	}
	_, e := s.db.Exec("INSERT OR REPLACE INTO native_operations VALUES(?,?,?)", r.ID, r.Target, string(encode(r)))
	if e != nil {
		return unavailable
	}
	return nil
}
func (s *Service) ReadNativeOperation(target string) ([]ToolReceipt, error) {
	if _, e := s.db.Exec(extensionSchema); e != nil {
		return nil, unavailable
	}
	rows, e := s.db.Query("SELECT data FROM native_operations WHERE target=? ORDER BY rowid DESC LIMIT 50", target)
	if e != nil {
		return nil, unavailable
	}
	defer rows.Close()
	out := []ToolReceipt{}
	for rows.Next() {
		var data string
		var r ToolReceipt
		if rows.Scan(&data) != nil || json.Unmarshal([]byte(data), &r) != nil {
			return nil, unavailable
		}
		out = append(out, r)
	}
	return out, rows.Err()
}
func (s *Service) ConfirmNativeChange(id, revision string) (ToolReceipt, error) {
	x := &s.extensions
	x.mu.Lock()
	defer x.mu.Unlock()
	p, ok := x.plans[id]
	delete(x.plans, id)
	if !ok || p.Revision != revision || p.Expires <= time.Now().Unix() {
		return ToolReceipt{}, reviewAgain
	}
	t, e := s.toolTarget(p.request.Project, p.target.ID)
	if e != nil {
		return ToolReceipt{}, e
	}
	t.Commands = p.target.Commands
	t.Version = p.target.Version
	fresh, e := s.prepareChange(t, p.request)
	if e != nil || fresh.Revision != revision {
		return ToolReceipt{}, reviewAgain
	}
	r := ToolReceipt{ID: id, Target: t.ID, Project: p.request.Project, Name: p.Name, Kind: p.Kind, Action: p.Action, Before: configStamp(t.Config), Checked: time.Now().Unix(), Status: "待原端操作"}
	if e = s.saveToolReceipt(r); e != nil {
		return ToolReceipt{}, e
	}
	if p.Action != "install" {
		maintainNative(p, &r)
		return r, s.saveToolReceipt(r)
	}
	if p.Kind == "plugin" && p.Route != "原端引导" {
		r.Status = installPlugin(p)
		r.After = configStamp(t.Config)
		return r, s.saveToolReceipt(r)
	}
	if p.Kind == "skill" {
		r.Status, r.After = installSkill(p)
		r.Owned = r.After != ""
		return r, s.saveToolReceipt(r)
	}
	if strings.HasPrefix(p.Route, "agy CLI ") {
		r.Status = registerAgy(p, r)
		r.Owned = strings.HasPrefix(r.Status, "agy 已回读")
		r.After = configStamp(t.Config)
		return r, s.saveToolReceipt(r)
	}
	if strings.HasPrefix(p.Route, "Codex CLI ") {
		r.Status = registerCodex(p, r)
		r.Owned = strings.HasPrefix(r.Status, "Codex 已回读")
		r.After = configStamp(t.Config)
		return r, s.saveToolReceipt(r)
	}
	return r, nil
}
func (s *Service) RecheckNativeChange(target, id string) (ToolReceipt, error) {
	x := &s.extensions
	x.mu.Lock()
	defer x.mu.Unlock()
	all, e := s.ReadNativeOperation(target)
	if e != nil {
		return ToolReceipt{}, e
	}
	for _, r := range all {
		if r.ID != id {
			continue
		}
		t, e := s.toolTarget(r.Project, r.Target)
		if e != nil {
			return r, e
		}
		r.Status = "原端未识别"
		for _, item := range toolCatalog([]ToolTarget{t}).Items {
			if (item.Name == r.Name || r.Kind == "plugin" && strings.HasPrefix(item.Name, r.Name+"@")) && item.Kind == r.Kind {
				r.Status = "原端已发现同名项 · " + item.State
			}
		}
		if r.Owned && r.Kind == "mcp" && r.After != configStamp(t.Config) {
			r.Status = "原端已变化 · 转原端管理"
		}
		r.Checked = time.Now().Unix()
		return r, s.saveToolReceipt(r)
	}
	return ToolReceipt{}, stale
}
