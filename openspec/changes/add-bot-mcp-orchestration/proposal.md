## Why

Windows 0.6.0.123 已能显示主控增量和派发独立子任务，但 [A15](../refactor-bot-conversations/specs/bot-conversations/spec.md) 只证明特定口令的路径。换一种表达可能落入普通聊天，模型写出的清单没有可执行卡片。Go 结算子任务后拼接回执，未证明主控能被唤醒并理解结果。

## What Changes

- 给隔离主控提供进程内 Argus MCP Server。主控按语义选择讨论、查询、澄清、分工、关联和请求派发。Go 复核用户授权并执行，移除自然语言派发对关键词和整句正则的依赖。
- 文字和卡片使用同一方案快照、命令与回执。让用户能看见派发入口、待答原因、真正启动的子会话及执行结果。
- 持久订阅任务事件，模型等待期间释放资源。有决定或结果需要综合时重建最小上下文。结构化回执始终可读，主控另给有出处的结论和建议。
- 新增 `bot-mcp-orchestration` 规格。保留 [V5-R1 至 R6](../../../docs/63-my-bot-architecture.md#bot-v5)、A01–A15 和既有交付记录。A15 的文字示例继续有效，不能据此限制可接受的措辞。

## Impact

本次仅设计。后续按 [BV5-10 至 BV5-16](../../../docs/02-roadmap.md#bot-mcp-plan) 实施，先核验本机 Codex App Server 的可隔离工具能力。五款执行者沿用既有能力表。现有普通只读会话继续适用 [MCP 隔离](../isolate-codex-mcp/proposal.md)。不建设外部业务 MCP 市场、不开放远程控制、不引入第二套执行引擎或常驻服务。Mock 不连接真实服务。
