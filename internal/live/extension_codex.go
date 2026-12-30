package live

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

// JSON import supports one remote or version-pinned npx definition. Never
// translate arbitrary commands, environment variables or auth headers.
func parseToolInput(r ToolRequest) (ToolRequest, error) {
	if r.Mode != "json" && r.Mode != "command" {
		return r, nil
	}
	bad := errors.New("仅支持单个 HTTPS 地址或 npx -y 包名@固定版本")
	var args []string
	if r.Mode == "json" {
		var obj map[string]any
		if json.Unmarshal([]byte(r.Source), &obj) != nil {
			return r, bad
		}
		if len(obj) == 1 && obj["mcpServers"] != nil {
			servers := nativeMap(obj["mcpServers"])
			if len(servers) != 1 {
				return r, bad
			}
			obj = nativeMap(servers[r.Name])
		}
		if len(obj) == 1 && obj["url"] != nil {
			r.Mode = "https"
			r.Source, _ = obj["url"].(string)
			return r, nil
		}
		if len(obj) != 2 || obj["command"] != "npx" {
			return r, bad
		}
		a, _ := obj["args"].([]any)
		args = []string{"npx"}
		for _, v := range a {
			value, _ := v.(string)
			args = append(args, value)
		}
	} else {
		args = strings.Fields(r.Source)
	}
	if len(args) != 3 || args[0] != "npx" || args[1] != "-y" {
		return r, bad
	}
	r.Mode = "npx"
	r.Source = args[2]
	return r, nil
}

func nativeRun(program, dir string, args ...string) ([]byte, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()
	cmd := agentCommand(ctx, program, args...)
	cmd.Dir = dir
	prepare(cmd)
	cmd.WaitDelay = time.Second
	if cmd.Env == nil {
		cmd.Env = isolatedEnv("NODE_OPTIONS=", "NODE_PATH=")
	}
	b, e := cmd.Output()
	if e != nil || len(b) > 2<<20 {
		return nil, unavailable
	}
	return b, nil
}

func preparePackage(p ToolPlan) (string, error) {
	node, e := exec.LookPath("node")
	if e != nil {
		return "", e
	}
	npm := filepath.Join(filepath.Dir(node), "node_modules", "npm", "bin", "npm-cli.js")
	if !regularProgram(npm) {
		return "", unavailable
	}
	base := filepath.Join(filepath.Dir(p.Destination), "mcp-packages")
	if e = os.MkdirAll(base, 0700); e != nil {
		return "", e
	}
	dir, e := os.MkdirTemp(base, p.Name+"-")
	if e != nil {
		return "", e
	}
	ok := false
	defer func() {
		if !ok {
			os.RemoveAll(dir)
		}
	}()
	_, e = nativeRun(npm, dir, "install", "--prefix", dir, "--ignore-scripts", "--no-audit", "--no-fund", "--save-exact", p.Summary)
	if e != nil {
		return "", e
	}
	at := strings.LastIndex(p.Summary, "@")
	root := filepath.Join(dir, "node_modules", p.Summary[:at])
	obj, e := nativeConfig(filepath.Join(root, "package.json"))
	if e != nil || obj["version"] != p.Summary[at+1:] || obj["name"] != p.Summary[:at] {
		return "", unavailable
	}
	bin, _ := obj["bin"].(string)
	if bins := nativeMap(obj["bin"]); len(bins) == 1 {
		for _, v := range bins {
			bin, _ = v.(string)
		}
	}
	entry := filepath.Join(root, bin)
	if !filepath.IsLocal(bin) || !regularProgram(entry) || physical(entry) != entry {
		return "", unavailable
	}
	ok = true
	return entry, nil
}
func registerCodex(p ToolPlan, r ToolReceipt) string {
	t := p.target
	args := []string{"mcp", "add", p.Name}
	switch p.Mode {
	case "https":
		args = append(args, "--url", p.Summary)
	case "npx":
		args = append(args, "--", "npx", "-y", p.Summary)
	case "npm":
		entry, e := preparePackage(p)
		if e != nil {
			return "预装未完成 · 请在原端核对 Node 与包入口"
		}
		args = append(args, "--", "node", entry)
	default:
		return "请在原端操作"
	}
	if configStamp(t.Config) != r.Before {
		return "配置已变化 · 请复查"
	}
	if _, e := nativeRun(t.program, t.root, args...); e != nil {
		return "注册待核对 · 请先复查"
	}
	b, e := nativeRun(t.program, t.root, "mcp", "get", p.Name, "--json")
	var row struct {
		Name      string
		Transport struct {
			URL, Command string
			Args         []string
		}
	}
	if e != nil || json.Unmarshal(b, &row) != nil || row.Name != p.Name {
		return "已请求注册 · 原端待复查"
	}
	if p.Mode == "https" && row.Transport.URL != p.Summary || p.Mode != "https" && (row.Transport.Command != args[4] || string(encode(row.Transport.Args)) != string(encode(args[5:]))) {
		return "原端定义待核对"
	}
	return "Codex 已回读 · 连接待验，需要认证时运行 codex mcp login " + p.Name
}
