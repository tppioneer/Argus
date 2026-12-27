package live

import (
	"argus.local/desktop/internal/agent"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

var agyPolicyMu sync.Mutex

const agyPolicy = `{"permissions":{"deny":["write_file(*)","command(*)","command(regex:.*)","unsandboxed(*)","read_url(*)","execute_url(*)","mcp(*)"],"ask":["read_file(*)"]}}`

// The task profile exposes only authenticated read tools. No project
// directory or terminal access is given to the ACP process itself.
const agyWorkerPolicy = `{"permissions":{"deny":["read_file(*)","write_file(*)","command(*)","command(regex:.*)","unsandboxed(*)","read_url(*)","execute_url(*)"],"allow":["mcp(argus/repo_read)","mcp(argus/repo_search)","mcp(argus/repo_check)"]}}`

// Support both the original file and clients that serialize keys in sorted
// order. Compare the complete compact document, including duplicate keys.
func sortedPolicy(raw string) string {
	var policy map[string]map[string][]string
	if err := json.Unmarshal([]byte(raw), &policy); err != nil {
		panic(err)
	}
	return string(encode(policy))
}

func agySettings(create bool) error {
	home, e := os.UserHomeDir()
	if e != nil {
		return errors.New("无法定位用户目录，请检查本机账户后重新检测。")
	}
	return ensureAgyPolicy(filepath.Join(home, ".gemini", "argus-acp"), create)
}
func ensureAgyPolicy(dir string, create bool) error { return checkAgyPolicy(dir, create, agyPolicy) }
func checkAgyPolicy(dir string, create bool, policy string) error {
	// Different installed versions can probe the same profile concurrently.
	agyPolicyMu.Lock()
	defer agyPolicyMu.Unlock()
	access := errors.New("无法读写 Antigravity 专用配置，请检查 " + dir + " 的访问权限后重新检测")
	if create {
		if err := os.MkdirAll(dir, 0700); err != nil {
			return access
		}
	}
	if entry, err := os.Lstat(dir); err != nil || !entry.IsDir() || entry.Mode()&os.ModeSymlink != 0 {
		return access
	}
	for _, name := range []string{"mcp_config.json", "hooks.json", "skills", "agents"} {
		if _, e := os.Lstat(filepath.Join(dir, name)); !os.IsNotExist(e) {
			return errors.New("请核对 " + dir + " 中的 " + name + "，额外扩展可能影响只读权限。未更改配置，核对后请重新检测。")
		}
	}
	file := filepath.Join(dir, "settings.json")
	if create {
		f, err := os.OpenFile(file, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
		if err == nil {
			_, writeErr := f.WriteString(policy)
			if closeErr := f.Close(); writeErr != nil || closeErr != nil {
				return access
			}
		} else if !os.IsExist(err) {
			return access
		}
	}
	if !regularProgram(file) {
		return access
	}
	b, err := os.ReadFile(file)
	if err != nil {
		return access
	}
	var compact bytes.Buffer
	if json.Compact(&compact, b) != nil || (compact.String() != policy && compact.String() != sortedPolicy(policy)) {
		return errors.New("只读权限与 " + file + " 不一致，未覆盖原文件。请核对配置后重新检测。")
	}
	return nil
}
func agyCommand(ctx context.Context, path, root string) *exec.Cmd {
	return agyProfileCommand(ctx, path, root, "argus-acp")
}
func agyWorkerCommand(ctx context.Context, path, root string) (*exec.Cmd, error) {
	home, e := os.UserHomeDir()
	if e != nil {
		return nil, e
	}
	const profile = "argus-worker-read"
	if e = checkAgyPolicy(filepath.Join(home, ".gemini", profile), true, agyWorkerPolicy); e != nil {
		return nil, e
	}
	return agyProfileCommand(ctx, path, root, profile), nil
}
func agyProfileCommand(ctx context.Context, path, root, profile string) *exec.Cmd {
	cmd := agentCommand(ctx, path, "acp", "--app-data-dir", profile, "--sandbox", "--include-default-customizations=false", "--disable-telemetry")
	cmd.Dir = root
	return cmd
}

func inspectAgy(ctx context.Context, i agent.Installation) agent.Installation {
	i.SetupStage = "cli"
	i.Version = cliOutput(ctx, i.Path, "--version")
	if i.Version == "" {
		return agyProblem(ctx, i, nil, "无法读取 agy 版本，请核对 CLI 路径后重新检测。")
	}
	help := cliOutput(ctx, i.Path, "acp", "--help")
	if help == "" {
		return agyProblem(ctx, i, nil, "无法读取 agy acp 参数，请检查 CLI 是否能正常启动。")
	}
	for _, flag := range []string{"--sandbox", "--app-data-dir", "--include-default-customizations", "--stdio", "--disable-telemetry"} {
		if !strings.Contains(help, flag) {
			return agyProblem(ctx, i, nil, "当前 agy 缺少 "+flag+"，请更新 CLI 或选择其他安装。")
		}
	}
	i.SetupStage = "profile"
	if err := agySettings(true); err != nil {
		i.Reason = err.Error()
		return i
	}
	i.Tools = "专用配置已就绪 · 仅读取获准的副本 · 禁止终端执行"
	i.SetupStage = "protocol"
	dir, err := os.MkdirTemp("", "argus-agy-")
	if err != nil {
		return agyProblem(ctx, i, err, "无法创建临时目录，请检查临时目录权限。")
	}
	defer os.RemoveAll(dir)
	c, err := startACP(agyCommand(ctx, i.Path, dir))
	if err != nil {
		return agyProblem(ctx, i, err, "无法启动 agy acp，请检查 CLI 路径与执行权限。")
	}
	defer c.close()
	h, err := c.initialize()
	if err != nil || h.AgentInfo.Name != "Antigravity ACP Server" {
		return agyProblem(ctx, i, err, "ACP 握手失败，请检查 Antigravity CLI 版本和安装位置后重新检测。")
	}
	i.Protocol = "ACP v1"
	i.SetupStage = "session"
	var data acpSession
	err = c.call("session/new", object{"cwd": dir, "mcpServers": []object{}}, &data)
	if err != nil || data.SessionID == "" {
		if agyNeedsAuth(err) {
			return agyLoginHint(ctx, i, strings.Contains(help, "--login"))
		}
		return agyProblem(ctx, i, err, "无法创建 ACP 会话，请检查服务状态和网络后重新检测。")
	}
	i.Account = "已登录"
	i.SetupStage = "models"
	data.detectModels(ctx, dir, &i)
	if i.DefaultModel == "" {
		return agyProblem(ctx, i, nil, "ACP 未返回默认模型，请检查账号模型权限和 agy models 后重新检测。")
	}
	if h.AgentCapabilities.MCPCapabilities.HTTP {
		i.Tools = "Bot 只读仓库工具待现场核验 · 未开放写入或终端"
	}
	i.Features = agent.Features{WorkerTools: h.AgentCapabilities.MCPCapabilities.HTTP, Image: h.AgentCapabilities.PromptCapabilities.Image, ReadOnly: true, Text: true, Resume: h.resume() || h.AgentCapabilities.LoadSession, Questions: true, Permission: true, Queue: true, Interrupt: true, Steer: true, Stream: true, ProjectRead: true}
	i.Features.ModelSwitch = i.Features.Resume && data.canSwitchModel()
	i.SetupStage = "ready"
	i.Reason = ""
	return i
}

func agyNeedsAuth(err error) bool {
	var rpc *rpcFailure
	if !errors.As(err, &rpc) {
		return false
	}
	msg := strings.ToLower(rpc.Message)
	return rpc.Code == 401 || strings.Contains(msg, "authentication required") || strings.Contains(msg, "not signed in") || strings.Contains(msg, "unauthenticated") || strings.Contains(msg, "login required")
}

func agyLoginHint(ctx context.Context, i agent.Installation, profileLogin bool) agent.Installation {
	// Never call a potentially interactive login on versions without --status.
	probe, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	i.Account = "需要登录"
	if strings.Contains(cliOutput(probe, i.Path, "login", "--help"), "--status") {
		cmd := agentCommand(probe, i.Path, "login", "--status")
		prepare(cmd)
		cmd.WaitDelay = time.Second
		out, err := cmd.CombinedOutput()
		if err == nil {
			i.Account = "CLI 已登录"
			i.Reason = "ACP 尚未识别本机登录。请检查网络和 CLI 版本后重新检测，无需重复登录。"
			return i
		}
		if !strings.Contains(strings.ToLower(string(out)), "not signed in") {
			i.Account = "登录状态未确认"
			return agyProblem(probe, i, err, "无法核实统一登录，请检查 agy login --status 和网络后重新检测。")
		}
		i.LoginAction = "unified"
	} else if probe.Err() != nil {
		return agyProblem(probe, i, probe.Err(), "登录检查未完成，请重新检测。")
	} else if profileLogin {
		i.LoginAction = "profile"
	} else {
		i.Reason = "当前 agy 未提供可识别的登录方式，请更新 CLI 后重新检测。"
		return i
	}
	i.Reason = "请在「设置 → Agent 与模型 → Antigravity」复制登录命令，在终端完成授权。返回 Argus 后自动重新检测。"
	return i
}

var agyProfileChanged = errors.New("Antigravity 专用配置已变化，请在设置中重新检测。")

func agyTurnNotice(ctx context.Context, err error, linked bool) string {
	switch {
	case errors.Is(err, agyProfileChanged):
		return err.Error()
	case agyNeedsAuth(err) && linked:
		return "原生会话需要授权，请检查 agy login --status 后重试。"
	case agyNeedsAuth(err):
		return "当前授权不可用，请在「设置 → Agent 与模型 → Antigravity」重新检测。"
	case ctx.Err() != nil:
		return "Antigravity 会话已中断，请检查连接。"
	default:
		return agyProblem(ctx, agent.Installation{}, err, "未取得完整回执，请在设置中重新检测 Antigravity。").Reason
	}
}

func agyProblem(ctx context.Context, i agent.Installation, err error, fallback string) agent.Installation {
	i.Reason = fallback
	var rpc *rpcFailure
	if ctx.Err() != nil {
		i.Reason = "Antigravity 检测超时，请确认网络和代理后重新检测。"
	} else if errors.As(err, &rpc) {
		msg := strings.ToLower(rpc.Message)
		switch {
		case strings.Contains(msg, "timeout"), strings.Contains(msg, "deadline exceeded"), strings.Contains(msg, "network"), strings.Contains(msg, "connection refused"):
			i.Reason = "无法连接 Antigravity 服务，请检查网络与代理后重新检测。"
		case rpc.Code == 403, strings.Contains(msg, "permission denied"):
			i.Reason = "服务拒绝访问，请核对账号权限后重新检测。"
		case strings.Contains(msg, "model"):
			i.SetupStage = "models"
			i.Reason = "无法读取模型，请核对 agy models 和账号模型权限后重新检测。"
		}
	}
	return i
}
