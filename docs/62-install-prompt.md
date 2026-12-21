# R04 · 复制 Codex CLI 安装提示词

Windows x64 0.6.0.37 在「接入本机 Agent」主按钮下方提供「复制安装提示词」。点击复制完整的[原文](../frontend/src/ui/codex-install.txt)，按钮短暂显示「已复制」。同一行仍可重新检测，页面不展开正文。未找到本机程序时，设置中心和真实会话的 Codex 卡片也提供入口。

提示词保留用户指定的安装目标 0.179.0。若用户在其他工具中执行这段提示词，可能改变全局 npm 安装版本。Argus 只负责复制文本，不安装软件、不改代理、不读取凭据或自动发送消息，也不会把这个版本作为接入限制。兼容性仍由[本机能力检测](60-agent-capabilities.md)判断。

[OpenSpec](../openspec/changes/copy-codex-install-prompt/design.md) · [React 组件](../frontend/src/ui/CopyInstallPrompt.tsx) · [Windows 验收流程](../frontend/scripts/live-journey.mjs)
