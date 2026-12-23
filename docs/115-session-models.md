# AG-25 至 AG-27 · 五款 Agent 的模型发现与原线程切换

Windows 0.6.0.110 · [OpenSpec](../openspec/changes/unify-session-models/design.md) · 接续 [FIX-20](114-workbench.md)

| 顺序 | 开发范围 | 验收 |
| --- | --- | --- |
| AG-25 | 安装能力和会话目录统一驱动设置与工作台。Codex 检查 turn/start 模型字段，OpenCode 保留 run、ACP 两条路径，Antigravity 使用 ACP 配置 | 从固定切到轮询，再切回。选择不发送，恢复不重放，旧回复模型不变 |
| AG-26 | DSH 新建及原生关联从 ACP 读取当前值及模型分组，取消固定 Flash | 原 sessionId 完成连续对话，核对实际请求模型、前文和工具范围 |
| AG-27 | ZCode 独立 CLI 从快照解析供应商、候选和推理档位，切换后订阅 | 相同目录、会话 ID 与权限，回环请求模型与选择一致，重开保留上下文 |

## 宿主与前端
Installation.Models 是可选 ID 列表，DefaultModel 表示探测时默认值或原线程快照当前值，ModelSource 说明来源。Features.ModelSwitch 为可选布尔能力，缺失按未声明处理。切换沿用 SetSessionModel(id, choice)，例如 auto 或 local/small。按原程序重新检测，恢复时刷新旧安装能力。Session.ModelChoice 记录下一次主动发送的选择，Session.Model 与 Item.Model 分别记录当前模型及逐轮归属。沿用 SQLite JSON，无需建表。

设置与输入框复用 Dropdown。执行中、已排队、待决定、固定任务或设备不支持时就地说明。轮询受当前产品的启用、禁用、候选、负载、游标约束。保持现有隔离与审批机制。Windows x64 共发一次体验版。

## 协议依据
- [DeepSeek Harness ACP](https://github.com/deepseek-ai/deepseek-harness/blob/9e7a0955611d0ce6ad198b8b750cbb90ee1d120b/packages/acp/acp/README.md#L66-L72) 使用真实选项值。不同 Flash ID 不推断等价。
- [ZCode 选模契约](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/packages/shared/src/zcode-protocol/index.ts#L2467-L2475) 与 [执行端](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/apps/zcode-cli/packages/bootstrap/src/zcode-protocol/server-operations.ts#L3142-L3151)。仅按会话修改，显式关闭工作区最近使用写入。
