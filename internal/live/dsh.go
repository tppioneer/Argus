package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

// Resolve npm's JavaScript entry directly. Shell shims do not receive arguments.
func findDSH() []agent.Installation {
	var list []agent.Installation
	name := filepath.Join("@deepseek-ai", "dsh", "lib", "bin.js")
	candidates := []string{filepath.Join(os.Getenv("APPDATA"), "npm", "node_modules", name)}
	for _, d := range filepath.SplitList(os.Getenv("PATH")) {
		if !filepath.IsAbs(d) {
			continue
		}
		candidates = append(candidates, filepath.Join(d, "node_modules", name), filepath.Join(d, "..", "lib", "node_modules", name))
		if filepath.Base(d) == ".bin" {
			candidates = append(candidates, filepath.Join(d, "..", name))
		}
	}
	for _, p := range candidates {
		if !regularProgram(p) {
			continue
		}
		var pkg struct {
			Name string
			Bin  struct{ Dsh string }
		}
		b, e := os.ReadFile(filepath.Join(filepath.Dir(p), "..", "package.json"))
		if e == nil && json.Unmarshal(b, &pkg) == nil && pkg.Name == "@deepseek-ai/dsh" && pkg.Bin.Dsh == "lib/bin.js" {
			list = append(list, agent.Installation{Agent: "dsh", Path: p, Source: "npm", Transport: "ACP"})
			break
		}
	}
	return list
}
func dshProgram(path string, args ...string) (string, []string) {
	if filepath.Base(path) == "bin.js" {
		node, _ := exec.LookPath("node")
		return node, append([]string{path}, args...)
	}
	return path, args
}

const dshModel = `["deepseek-official","deepseek-v4-flash"]`

func dshCommand(ctx context.Context, path, root string) (*exec.Cmd, error) {
	patch := filepath.Join(root, "argus.yml")
	var rows []object
	for _, id := range strings.Fields("plugin-manager tool-plugin-manager remote-access typert-gateway llm-retry tool-bash tool-pwsh tool-jobs tool-fs tool-fs-search agent-instructions skill-filesystem tool-skill upstream-skills subagent agent-team tool-agent-team subagent-spawn-in-process subagent-fork-in-process tool-subagent-control tool-subagent tool-subagent-fork workflow-ptc tool-workflow tool-todo tool-goal web web-search-deepseek web-deepseek-api web-fetch-http tool-web mcp-resources") {
		rows = append(rows, object{"id": id, "disabled": true})
	}
	if e := os.WriteFile(patch, encode(rows), 0600); e != nil {
		return nil, e
	}
	program, args := dshProgram(path, "--profile", "acp", "--patch", patch)
	if program == "" {
		return nil, errors.New("请检查 Node.js 安装")
	}
	cmd := exec.CommandContext(ctx, program, args...)
	cmd.Dir = root
	cmd.Env = append(isolatedEnv("DSH_", "NODE_OPTIONS=", "NODE_PATH="), "DSH_HOME="+filepath.Join(root, "profile"))
	return cmd, nil
}
func inspectDSH(ctx context.Context, i agent.Installation) agent.Installation {
	program, args := dshProgram(i.Path, "--version")
	i.Version = cliOutput(ctx, program, args...)
	i.Reason = "无法核验 DSH acp profile，请检查官方发行版和 Node.js"
	dir, e := os.MkdirTemp("", "argus-dsh-")
	if e != nil {
		return i
	}
	defer os.RemoveAll(dir)
	cmd, e := dshCommand(ctx, i.Path, dir)
	if e != nil || i.Version == "" {
		return i
	}
	h, e := probeACP(ctx, cmd)
	if e != nil || h.AgentInfo.Name != "deepseek-harness-acp" || !h.resume() {
		return i
	}
	i.Protocol = "ACP v1 · acp profile"
	i.Tools = "隔离目录 · 禁用原生工具及自动重试 · 仅附加指定源码"
	i.Account = "独立配置使用 DEEPSEEK_API_KEY"
	i.Reason = "请在本机为 DSH 配置 DEEPSEEK_API_KEY 后重启 Argus"
	if os.Getenv("DEEPSEEK_API_KEY") == "" {
		return i
	}
	// The profile patch was audited against this bundle layout.
	if !dshBundles(i.Path) {
		i.Reason = "尚未核验此 DSH 工具清单，仅提供诊断和回看"
		return i
	}
	i.Reason = ""
	i.Features = agent.Features{Text: true, ReadOnly: true, ProjectRead: true, Propose: true, Apply: true, Verify: true, Resume: true, Queue: true, Stream: true, Interrupt: true}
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
