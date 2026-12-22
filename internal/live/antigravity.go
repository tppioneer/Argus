package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

const agyLogin = "agy acp --app-data-dir argus-acp --login"
const agyPolicy = `{"permissions":{"deny":["write_file(*)","command(*)","command(regex:.*)","unsandboxed(*)","read_url(*)","execute_url(*)","mcp(*)"],"ask":["read_file(*)"]}}`

func agySettings(create bool) error {
	home, e := os.UserHomeDir()
	if e != nil {
		return e
	}
	return ensureAgyPolicy(filepath.Join(home, ".gemini", "argus-acp"), create)
}
func ensureAgyPolicy(dir string, create bool) error {
	var e error
	file := filepath.Join(dir, "settings.json")
	if create {
		if e = os.MkdirAll(dir, 0700); e != nil {
			return e
		}
		f, err := os.OpenFile(file, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
		if err == nil {
			_, e = f.WriteString(agyPolicy)
			f.Close()
			if e != nil {
				return e
			}
		}
	}
	b, e := os.ReadFile(file)
	if e != nil || !regularProgram(file) || strings.TrimSpace(string(b)) != agyPolicy {
		return errors.New("请先核对 Argus 专用权限配置，未覆盖已有文件")
	}
	for _, name := range []string{"mcp_config.json", "hooks.json", "skills", "agents"} {
		if _, e := os.Lstat(filepath.Join(dir, name)); !os.IsNotExist(e) {
			return errors.New("专用目录中存在额外扩展，保留本地回看")
		}
	}
	return nil
}
func agyCommand(ctx context.Context, path, root string) *exec.Cmd {
	cmd := agentCommand(ctx, path, "acp", "--app-data-dir", "argus-acp", "--sandbox", "--include-default-customizations=false", "--disable-telemetry")
	cmd.Dir = root
	return cmd
}
func inspectAgy(ctx context.Context, i agent.Installation) agent.Installation {
	i.Version = cliOutput(ctx, i.Path, "--version")
	help := cliOutput(ctx, i.Path, "acp", "--help")
	i.Reason = "请检查 agy acp 的沙箱、独立配置和登录参数"
	for _, flag := range []string{"--sandbox", "--app-data-dir", "--include-default-customizations", "--login", "--stdio"} {
		if i.Version == "" || !strings.Contains(help, flag) {
			return i
		}
	}
	dir, e := os.MkdirTemp("", "argus-agy-")
	if e != nil {
		return i
	}
	defer os.RemoveAll(dir)
	c, e := startACP(agyCommand(ctx, i.Path, dir))
	if e != nil {
		return i
	}
	defer c.close()
	h, e := c.initialize()
	if e != nil || h.AgentInfo.Name != "Antigravity ACP Server" {
		return i
	}
	i.Protocol = "ACP v1"
	i.Account = "请在终端执行 " + agyLogin
	i.Tools = "专用配置 · 仅支持单次读取 · Windows 终端执行关闭"
	if e = agySettings(false); e != nil {
		i.Reason = e.Error()
		return i
	}
	i.Reason = "请核对专用账号登录和模型"
	var data struct {
		SessionID     string
		ConfigOptions []struct {
			ID, CurrentValue string
			Options          []struct{ Value string }
		}
	}
	if c.call("session/new", object{"cwd": dir, "mcpServers": []object{}}, &data) != nil || data.SessionID == "" {
		return i
	}
	for _, o := range data.ConfigOptions {
		if o.ID == "model" {
			i.DefaultModel = o.CurrentValue
			for _, m := range o.Options {
				if m.Value != "" {
					i.Models = append(i.Models, m.Value)
				}
			}
		}
	}
	if i.DefaultModel == "" {
		return i
	}
	i.Account = "已取得 CLI 模型 · " + i.DefaultModel
	i.Features = agent.Features{Image: h.AgentCapabilities.PromptCapabilities.Image, ReadOnly: true, Text: true, Resume: h.resume() || h.AgentCapabilities.LoadSession, Questions: true, Permission: true, Queue: true, Interrupt: true, Steer: true, Stream: true, ProjectRead: true}
	i.Reason = ""
	return i
}

// Set up only our dedicated profile after the user chooses it in Settings.
func (s *Service) PrepareAntigravity(path string) error {
	info, err := s.InspectAgent("agy", path, true)
	if err != nil || info.Protocol != "ACP v1" {
		return errors.New("请先检测官方 agy CLI")
	}
	if err = agySettings(true); err != nil {
		return err
	}
	return nil
}
