package live

import (
	"argus.local/desktop/internal/agent"

	"context"

	"errors"
	"os"
	"os/exec"
	"slices"
	"strings"

	"time"
)

func agySupportsYOLO(help string) bool {
	return slices.Contains(strings.Fields(help), "--dangerously-skip-permissions")
}
func agyCommand(ctx context.Context, path, dir string) *exec.Cmd {
	cmd := agentCommand(ctx, path, "acp")
	cmd.Dir = dir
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
	if !strings.Contains(help, "--stdio") {
		return agyProblem(ctx, i, nil, "请检查 agy acp 的标准输入输出支持")
	}
	i.Tools = "原生执行权限 · 会话内确认"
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
		_, current, _ := data.model()
		i.MissingModel = current == "" && ctx.Err() == nil && i.ModelIssue == ""
		return agyProblem(ctx, i, nil, "ACP 未返回默认模型，请检查账号模型权限和 agy models 后重新检测。")
	}
	if h.AgentCapabilities.MCPCapabilities.HTTP {
		i.Tools = "原生执行权限 · 支持任务工具"
	}
	i.Features = agent.Features{WorkerTools: h.AgentCapabilities.MCPCapabilities.HTTP, Image: h.AgentCapabilities.PromptCapabilities.Image, ReadOnly: true, Text: true, Resume: h.resume() || h.AgentCapabilities.LoadSession, Questions: true, Permission: true, Queue: true, Interrupt: true, Steer: true, Stream: true, ProjectRead: true}
	i.Features.ModelSwitch = i.Features.Resume && data.canSwitchModel()
	// Reuse the empty readiness session. Never send /usage as a user turn.
	probeACPEfforts(c, data, &i, nil)
	_, _, i.AccessModes = data.agyModes()
	if agySupportsYOLO(help) {
		if !slices.Contains(i.AccessModes, "yolo") {
			i.AccessModes = append(i.AccessModes, "yolo")
		}
		i.AccessIssue = ""
	} else {
		i.AccessIssue = "当前 Antigravity CLI 不支持 --dangerously-skip-permissions（不以自动模式替代）"
	}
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
	return rpc.Code == -32000 || rpc.Code == 401 || strings.Contains(msg, "authentication required") || strings.Contains(msg, "not signed in") || strings.Contains(msg, "unauthenticated") || strings.Contains(msg, "login required")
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

func agyTurnNotice(ctx context.Context, err error, linked bool) string {
	if ctx.Err() == context.DeadlineExceeded {
		return "已到 10 分钟执行上限，请核对部分回复后继续。"
	}
	switch agyReason(err) {
	case "idle_timeout":
		return "本轮连续 10 分钟未收到进展，已停止等待。请核对原会话和工具执行结果后再继续。"
	case "max_tokens":
		return "模型达到输出长度上限，请核对已有回复后分段继续。"
	case "max_turn_requests":
		return "本轮达到原端请求次数上限，请先核对已执行的工具，再继续剩余步骤。"
	case "refusal":
		return "模型拒绝继续本轮，请核对请求内容后调整提问。"
	case "other":
		return "Antigravity 返回未识别的停止原因，请核对原会话后继续。"
	case "cancelled":
		return "Antigravity 已取消本轮，请核对原会话后继续。"
	case "empty":
		return "未收到正文，请核对模型后继续。"
	case "network":
		return "网络连接中断，请检查网络与代理后继续。"
	case "exit":
		return "ACP 输出流在回执前关闭，请核对原会话后恢复连接。"
	case "guide":
		return "引导未获确认，请核对原会话，可改用排队。"
	}
	switch {
	case agyNeedsAuth(err) && linked:
		return "原生会话需要授权，请检查 agy login --status 后重试。"
	case agyNeedsAuth(err):
		return "当前授权不可用，请在「设置 → Agent 与模型 → Antigravity」重新检测。"
	case ctx.Err() != nil:
		return "Antigravity 会话已中断，请检查连接。"
	default:
		return agyProblem(ctx, agent.Installation{}, err, "ACP 回执异常，请核对原会话后重新检测 Antigravity。").Reason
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
