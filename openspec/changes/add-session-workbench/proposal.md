## Why

用户在多个原生客户端和 Argus 中同时工作。项目订阅解决会话发现，仍需要把关心的会话放到同一台面，快速识别哪些需要人处理，并知道哪些状态来自可核实的运行现场。

## What Changes

- WB-05.1 将侧栏工作台改为单入口，先浏览全部台面，再打开详情。

- 采用[工作台 V3](../../../docs/129-workbench-v3.md)，支持多台面、跨项目关联、中心辐射、自适应布局、等待优先聚合和返回原位。
- 增加只读执行状态投影，复用五款 Agent 的本端执行和决定链路。原端能力按实例和证据分级，明确标识实时、定时和仅同步会话。
- 复用已有待处理和原会话答复，不新增调度、授权、模型调用或会话间依赖。

## Capabilities

### New Capabilities
- `session-workbench` 负责台面、布局、注意力和导航。
- `session-observation` 负责身份、来源能力、状态归并和轻量同步。

### Modified Capabilities

无。项目同步仍负责目录元数据，工作台选择只建立引用。

## Impact

规划增量涉及 Go 宿主、SQLite、Wails 端口、前端与 Mock。见[设计](design.md)、[适配器核对](../../../docs/130-session-observation.md)和[工作计划](../../../docs/02-roadmap.md#boards-v3)。[WB-01 至 WB-05 实施记录](../../../docs/131-workbench-delivery.md)列出新增端口和数据库版本。[WB-06 至 WB-10 实施记录](../../../docs/133-native-observation.md) 分开说明原端事件、快照与索引。
