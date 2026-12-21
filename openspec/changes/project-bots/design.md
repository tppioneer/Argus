## Context

BOT-01 · 用户已确认 MOCK-UI。真实工作区需要独立于历史模拟批次的项目 Bot，遵循 UI-05。

## Goals / Non-Goals

从我的 Bot 创建和切换，选定唯一项目与宿主，分别编辑主控、子执行者的提示和工具引用。示例可新增、编辑、隐藏和排序，点击只另起一行填入当前草稿。

## Decisions

真实库 v6 使用 project_bots 按 ID、版本和绑定项目保存配置，宿主复核本机 Agent 路径和目录身份。角色的外部 MCP 引用默认空，仅保存配置意向，不能改变只读进程权限。每个 Bot 单独保存窗口草稿。

## Risks / Trade-offs

绑定不随子 Agent 变化，取消编辑不覆盖原卡片，点示例不调用模型。

## Migration Plan

保留已有真实会话和 Mock 数据。先核对主流程，再发布 Windows x64。
