## Why

Windows .245（967180f）中，Bot 模型设置保存主控模型和分产品轮询池，输入区另存子 Agent 选择，主动工作固定走主控安装。用户无法从一处判断下一项交给谁。已经执行的单项遇到困难时，普通会话交接不能保留 Bot 的任务授权、执行归属和回执链。

## What Changes

- 采用 UCD 1.3，经本轮裁决 **主控 Agent 创建后固定**。保留创建时选择，已建 Bot 只显示主控标识。排除 07–09、23–24 及其他画面中的主控切换操作与后效。
- 合并执行配置。主控模型快捷选择影响整个 Bot 的后续主控调用。子任务支持跟随主控 Agent 或独立执行通道，以及沿用设置、固定、负载轮询。按需与主动共用配置和并发上限。
- 区分新任务的一次性指定和已执行任务的移交。移交仅针对用户选中的原任务，先停止、再展示实际交接内容，确认后新开接手线程，保留工作成果与回传关系。
- 无第二套编排器。普通会话移交、项目助手和主控 R6 边界保持原状。不做主控迁移接口、隐藏开关、跨版本转换或自动跨 Agent 降级。

## Capabilities

### New Capabilities

- `bot-execution`：统一执行配置、单次指定和任务移交。

### Modified Capabilities

无已归档主规范变更。保留 `bot-proactive-work` 与 `bot-model-routing` 已交付记录。本增量覆盖其输入区子 Agent 选择、主动工作执行者取值和显式移交后的续办规则。

## Impact

影响 ProjectBots、BotPort、Mock、Live Service、任务授权、SQLite 任务历史、三视图和同版恢复。仅规划，未改变客户端。见[架构](../../../docs/63-my-bot-architecture.md#bex)、[开发计划](../../../docs/02-roadmap.md#bex)与[原型裁决和验收](verification.md)。
