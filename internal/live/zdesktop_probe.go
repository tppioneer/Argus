package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"os"
)

func zWorkspace(dir string) object { return object{"workspacePath": dir, "workspaceKey": dir} }

// Workspace subscription is a capability check only. Session commands use
// the negotiated Protocol 1 surface. Never retry a send over another API.
func (p *zPeer) workspaceSubscription(dir string) bool {
	var sub struct {
		Ack struct{ SubscriptionID, Mode string }
	}
	err := p.call("v4/conversation/subscribe", object{"connectionId": uid(), "topic": "workspace-config/" + dir, "clientMode": "desktop-continuous", "workspace": zWorkspace(dir)}, &sub)
	return err == nil && sub.Ack.SubscriptionID != "" && sub.Ack.Mode == "snapshot"
}

func inspectZDesktop(ctx context.Context, i agent.Installation) agent.Installation {
	profile, err := zDesktopProfile(i.Path)
	i.Version = profile.version
	i.Transport = "桌面版 · 内置 App Server"
	if err != nil {
		i.Reason = err.Error()
		return i
	}
	i.Reason = "无法连接 ZCode 内置 App Server，请核对桌面版安装"
	dir, err := os.MkdirTemp("", "argus-zcode-probe-")
	if err != nil {
		return i
	}
	defer os.RemoveAll(dir)
	c, err := startACP(profile.command(ctx, dir, dir))
	if err != nil {
		return i
	}
	defer closeZDesktop(c)
	p := zPeer{pipe: c, desktop: true}
	v4 := p.workspaceSubscription(dir)
	snap, err := p.connect(dir, "", "", "")
	i.Reason = "未获取桌面模型，请在 ZCode 设置中检查自定义模型或登录后重新检测"
	if err != nil {
		if err == errZCredential {
			i.Reason = err.Error()
		}
		return i
	}
	if i.Version == "" {
		i.Version = "Desktop"
	}
	i.Protocol = "ZCode Protocol 1 · NDJSON"
	if v4 {
		i.Protocol += " · V4 工作区"
	}
	catalog := snap.catalog()
	if catalog.DefaultModel == "" {
		i.MissingModel = ctx.Err() == nil
		if i.MissingModel {
			i.Reason = "ZCode 尚未配置默认模型"
		}
		return i
	}
	i.DefaultModel, i.ModelSource, i.Models = catalog.DefaultModel, "ZCode 桌面版 · 原生模型", catalog.Models
	i.Account = "复用桌面配置 · 发送时验证授权"
	i.Tools = "原生执行权限 · Bot 独立会话库"
	i.Features = agent.Features{
		ModelSwitch: catalog.Features.ModelSwitch, Text: true, Stream: true, ReadOnly: true, Resume: true,
		Interrupt: true, Questions: true, Queue: true, ProjectRead: true, Propose: true, Apply: true, Verify: true,
		WorkerTools: zWorkerSupported(i.Version, true),
	}
	i.AccessModes, i.AccessIssue = p.probeAccessModes(dir, snap)
	applyCapabilities(&i, catalog)
	i.Reason = ""
	return i
}
