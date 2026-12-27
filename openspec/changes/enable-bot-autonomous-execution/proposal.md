## Why

Windows 0.6.0.144 已有强制委派、独立执行、事件唤醒与引用式汇总。现有主控直接派发只覆盖只读任务，子任务分析主要依靠材料。修改要经过单文件方案、固定验证与多次确认。用户希望把明确的工程目标交给执行者，只在真正需要判断时介入。

## What Changes

- 新建 Bot 任务按目标和交付范围授权，清楚的多项要求可同轮建单与派发。继续使用项目内对话、独立子任务和六项约束。
- 将 Worktree 准备前移，先验证 Codex，再分能力接入 OpenCode、DSH、Antigravity、ZCode。让执行者自主读仓、编辑、验证、修正。
- Go 宿主核实执行证据、按授权交付、触发只读验收及必要续办。简化对话，复用工作台与待处理。
- BT-01 仅交付文档。BT-02 至 BT-12 待开发。没有调整普通会话权限、启用整机全权或新增后台常驻服务。

## Capabilities

### New Capabilities

- `bot-autonomous-execution` — 新任务的目标授权、工作区、原生执行、交付、证据与人机交互。

### Modified Capabilities

已交付提案留作历史。新路径对既有 MCP 派发、材料分析及 Git 交付约束的取代范围见[决策与兼容](design.md)。旧记录不迁移授权。

## Impact

[架构与复用清单](../../../docs/63-my-bot-architecture.md#bt) · [契约](../../../docs/05-contract.md#bt-contract) · [存储](../../../docs/07-storage.md#bt-storage) · [开发计划](../../../docs/02-roadmap.md#bt-plan) · [工单与验收](../../../docs/135-bot-autonomous-execution.md)。实施涉及 Go 宿主、原生适配器、SQLite、Wails 和共享 React 界面。当前无代码变更。
