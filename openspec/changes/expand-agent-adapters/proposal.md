## Why

V0.5 的 Codex 主控和 OpenCode 文本分析已经能协作。接入更多执行者后，用户需要知道本机究竟能用哪一个程序、它能处理什么任务、换人后保留什么，以及下一步由谁授权。桌面应用、命令行程序、原生会话和工具权限不能相互推断。

## What Changes

- V0.6 建立共用的 Agent Client Protocol（ACP）客户端，升级 OpenCode，保留已有文本会话。把同项目交接由二选一扩为按能力选择目标。
- V0.7 接入 DeepSeek Harness（DSH）和 Google Antigravity CLI。各自验证运行环境、权限和恢复能力。
- V0.8 验证 ZCode 独立 CLI 的 ZCode Protocol，并按执行者逐项开放受控修改与测试。
- V0.9 复验同项目多执行者协作，覆盖六单拆解、追加、决策、手动重试、交接与逐分支交付。
- 先提供普通会话，再开放符合条件的 Bot 子任务。保留 Codex 主控和 Argus 统一调度、授权、工作树、Git 交付。

## Capabilities

### New Capabilities

- `agent-installations`：CLI 发现、诊断、能力判定与界面提示。
- `agent-session-adapters`：四个执行者的协议接入、事件、决定和恢复。
- `multi-agent-execution`：同项目交接、按任务派发、受控变更与交付。

## Impact

涉及 Go 的 agent.Catalog、live.Service、SQLite 会话与任务记录、Wails 契约、设置、普通会话、待处理及我的 Bot。旧数据与原传输方式继续可读。Mock 保持隔离。V1.0 仍由 GA-01 至 GA-03 承接项目管理、升级恢复和端到端复验。

本变更为计划，尚未交付客户端功能。参见[版本路线](../../../docs/02-roadmap.md)、[技术决策](design.md)、[证据与参考](research.md)和[分期任务](tasks.md)。
