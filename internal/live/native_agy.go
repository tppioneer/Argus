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

func init() { registerACP("agy", linkedACP{"Antigravity ACP Server", linkedAgy}) }

// The default history store and the dedicated new-chat profile have
// independent authentication. Only the linked route may use this declaration.
// Validate the executable first; ACP list/load recheck the native login.
func historyInstallation(i agent.Installation) agent.Installation {
	if i.Agent != "agy" || i.Protocol != "ACP v1" || i.Version == "" {
		return i
	}
	i.Features = agent.Features{Text: true, Resume: true, ReadOnly: true, Queue: true, Interrupt: true, Stream: true}
	i.SetupStage, i.LoginAction, i.ModelSource = "", "", ""
	i.Account = "Antigravity CLI · 原生会话"
	i.Tools = "独立权限设置 · 不批准工具请求"
	i.DefaultModel = ""
	i.Models = nil
	i.Reason = ""
	return i
}

func linkedAgy(ctx context.Context, path, root, cwd string) (*exec.Cmd, string, error) {
	help := cliOutput(ctx, path, "acp", "--help")
	for _, flag := range []string{"--cli_dir_name", "--app-data-dir", "--include-default-customizations", "--sandbox"} {
		if !strings.Contains(help, flag) {
			return nil, "", errors.New("当前 agy 无法隔离原生会话的权限设置，请升级 CLI")
		}
	}
	home, e := os.UserHomeDir()
	if e != nil {
		return nil, "", e
	}
	base := filepath.Join(home, ".gemini", "antigravity-cli")
	policy := filepath.Join(base, "argus-history")
	// These settings are shared across CLI profiles, not scoped by cli_dir_name.
	for _, dir := range []string{base, filepath.Join(home, ".gemini", "config"), policy} {
		for _, name := range []string{"hooks.json", "mcp_config.json"} {
			file := filepath.Join(dir, name)
			if _, err := os.Lstat(file); os.IsNotExist(err) {
				continue
			}
			b, err := os.ReadFile(file)
			var cfg map[string]json.RawMessage
			if err == nil && regularProgram(file) && (len(strings.TrimSpace(string(b))) == 0 || json.Unmarshal(b, &cfg) == nil && len(cfg) == 0) {
				continue
			}
			return nil, "", errors.New("Antigravity 原配置存在共享扩展，无法确认只读权限，未修改原配置")
		}
	}
	if e = ensureAgyPolicy(policy, true); e != nil {
		return nil, "", e
	}
	cmd := agentCommand(ctx, path, "acp", "--app-data-dir", "antigravity-cli", "--cli_dir_name", "argus-history", "--sandbox", "--include-default-customizations=false", "--disable-telemetry")
	cmd.Dir = root
	return cmd, digest(encode([]string{"agy", base})), nil
}
