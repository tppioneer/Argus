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

## 实现与验证记录

安装适配器声明 ModelSwitch，通用选模和分配逻辑不再按产品名称放行。Installation.SessionModels 为可选布尔字段，表示当前目录来自已绑定的会话。原安装重新探测后保留该会话的目录。更新目录时保持仍有效的模型顺序，避免当前模型置前造成轮询游标偏移。旧版本未写入能力字段的本地会话在重开时按绑定安装探测。

- AG-25　Codex 0.172.0 与 0.179.0 的 turn/start 切换、重开和忙时排队均通过。OpenCode 1.19.6 的 run 与 ACP 均在原线程切换。Antigravity 通过受控 ACP 历史会话验证。Chromium 使用模拟宿主逐一检查五款 Agent（含 OpenCode 两种传输）在工作台从固定切至轮询、再指定模型，保留草稿。
- AG-26　Linux 官方 DSH 0.3.0-rc.4 通过 ACP 读取分组和原始元组。实际回环请求依次为 deepseek-v4-flash、deepseek-v4-pro、deepseek-flash、deepseek-v4-pro，后两次由自动轮询选取。逐轮校验历史问答和回复模型。结束时等待 session/close 完成持久化，再退出进程。外部 CLI 创建的 Flash 会话关联后在原 ID 改用 Pro，下一次请求带有前文。历史回放范围仍受 ACP 限制。
- AG-27　Linux 上游源码构建 ZCode 4.2.0 独立 CLI，按 create 或 resume 快照获取完整目录。订阅快照可能只返回当前模型，保留原目录并复核实际选中值。使用目标声明的默认推理档位，未提供默认时采用首个声明档位。tiny → small → tiny → small 四轮回环请求、停止和任务回执通过。外部 tiny 会话在原 ID 改为 small，已核对前文和重新读取的四条消息。
- 新增可选验收变量 ARGUS_FIXTURE_MODEL，配合 TestNativeHandoff 既有临时会话环境，在首次接续前指定目标 ID。TestDshAnalysis 与 TestZCodeCLI 使用各自本机 CLI 和回环服务。TestZCodeSession 使用受控协议响应核对推理档位、原会话、权限与停止。
- 本地 npm ci、npm run verify（32 项、13 个契约事件）、Go 主流程、go vet、DSH 与 OpenCode 并行提案和独立工作区均通过。Windows 安装、升级与 WebView2 走查以 [Actions](https://github.com/tppioneer/Argus/actions) 对应提交为准。未使用真实用户凭据或计费服务，ZCode 桌面专属会话不在独立 CLI 验收范围。

[体验版及校验值](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.110)
