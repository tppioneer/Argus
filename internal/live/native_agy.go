package live

import (
	"argus.local/desktop/internal/agent"
	"context"

	"os"
	"os/exec"
	"path/filepath"
	"slices"
)

func init() { registerACP("agy", linkedACP{"Antigravity ACP Server", linkedAgy}) }

// History probes do not establish execution permissions.
// Validate the executable first; ACP list/load recheck the native login.
func historyInstallation(i agent.Installation) agent.Installation {
	if i.Agent != "agy" || i.Protocol != "ACP v1" || i.Version == "" {
		return i
	}
	i.Features = agent.Features{Permission: true, Text: true, Resume: true, ReadOnly: true, Queue: true, Interrupt: true, Stream: true}
	i.Features.Effort = len(i.Reasoning) > 0
	i.Features.SessionAccess = len(i.AccessModes) > 1 || slices.Contains(i.AccessModes, "yolo")
	i.SetupStage, i.LoginAction, i.ModelSource = "", "", ""
	i.Account = "Antigravity CLI · 原生会话"
	i.Tools = "原生权限 · 请求在会话内确认"
	i.DefaultModel = ""
	i.Models = nil
	i.Reason = ""
	return i
}

func linkedAgy(ctx context.Context, path, root, cwd string) (*exec.Cmd, string, error) {
	home, e := os.UserHomeDir()
	if e != nil {
		return nil, "", e
	}
	base := filepath.Join(home, ".gemini", "antigravity-cli")
	cmd := agentCommand(ctx, path, "acp")
	cmd.Dir = root
	return cmd, digest(encode([]string{"agy", base})), nil
}
