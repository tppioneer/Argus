# R04 · 复制 Codex CLI 安装提示词

> 本页保留 R04 历史验收记录。自 [AG-11 · 0.6.0.77](105-agent-install.md) 起，安装引导覆盖五款产品，Codex 不再指定安装版本。

Windows x64 0.6.0.37 在「接入本机 Agent」主按钮下方提供「复制安装提示词」。点击复制完整的[当时的原文](https://github.com/tppioneer/Argus/blob/v0.6.0.76/frontend/src/ui/codex-install.txt)，按钮短暂显示「已复制」。同一行仍可重新检测，页面不展开正文。未找到本机程序时，设置中心和真实会话的 Codex 卡片也提供入口。

当时的提示词保留用户指定的安装目标 0.179.0。若用户在其他工具中执行这段提示词，可能改变全局 npm 安装版本。Argus 只负责复制文本，不安装软件、不改代理、不读取凭据或自动发送消息，也不会把这个版本作为接入限制。兼容性仍由[本机能力检测](60-agent-capabilities.md)判断。

[OpenSpec](../openspec/changes/copy-codex-install-prompt/design.md) · [React 组件](../frontend/src/ui/CopyInstallPrompt.tsx) · [Windows 验收流程](../frontend/scripts/live-journey.mjs)

## Windows 实测

[0.172.0 环境](https://github.com/tppioneer/Argus/actions/runs/50798036518/job/156764774260) 和 [0.179.0 环境](https://github.com/tppioneer/Argus/actions/runs/50798036518/job/156764774287) 均在 Windows WebView2 的接入页点击复制。两组均在隔离的 CI 机器上回读 Windows 剪贴板，仅统一系统换行，正文、命令与缩进全部相符。确认复制后继续原有接入、只读对话和重启续聊流程，未执行安装提示词。前端通过 32 项主流程、13 项事件回放与 39 份冻结参考核对。

| 点击前 | 复制成功 |
| --- | --- |
| ![接入本机 Agent](evidence/r04-windows/codex-install.png) | ![已复制](evidence/r04-windows/codex-copied.png) |
