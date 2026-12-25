# 五款 Agent 的会话执行状态观测

> WB-06 至 WB-10 的最终授权方式、事件有效期及逐端验证见[实施记录](133-native-observation.md)。下文保留设计时的调研和候选途径。

[WB-01 至 WB-05 已落实本端投影和索引展示](131-workbench-delivery.md)。外部实时观测仍为设计提案。 按 Argus Windows 0.6.0.137（`c042ec9`）核对。[工作台 V3](129-workbench-v3.md) · [开发顺序](02-roadmap.md#boards-v3) · [OpenSpec](../openspec/changes/add-session-workbench/specs/session-observation/spec.md)

## 先看这轮任务在哪里执行

例如，同一条 Codex 会话先在 VS Code 运行，随后在 Argus 续聊。前一轮需要原执行端提供可信状态，后一轮可以直接使用 Argus 自己的执行记录。再次回到 VS Code 后，不能沿用 Argus 上次的绿色完成标志代表外部新一轮。同一个会话的观测能力会随执行端改变。

| Agent | Argus 持有本轮，已有进展和终态来源 | 现有结构化等待 | 其他客户端执行，当前可承诺的范围 | 下一步 |
|---|---|---|---|---|
| Codex | 独立 App Server 的线程、轮次和流事件 | 支持指定的用户提问 | 目录索引，有局部活动线索 | 验证同一服务实例的线程状态及通知范围 |
| OpenCode | 普通 CLI 的 JSON 输出，另有 ACP 路径 | 两条路径均未接通用户答复 | 列表，既有 HTTP 来源需另行验证 | 优先验证同实例 HTTP 快照、SSE、待决问题 |
| DeepSeek Harness（DSH） | ACP 本轮通知和 prompt 返回 | 当前未接通 | ACP 列表 | 验证已授权的原 Host 是否提供只读 follow |
| Antigravity（agy） | ACP 本轮通知和 prompt 返回 | 特定表单及受限单次读取 | 登录和资料库可见范围内的列表 | 核实原端独立订阅能力，未证实时只展示索引 |
| ZCode | 本次 CLI 连接的有序会话事件 | 支持指定的单选提问 | 列表中有状态线索 | 验证原服务的只读快照，不直接复用恢复流程 |

五款的 **Argus 执行路径** 都有可复用信号。五款都还没有经过本项目验证的 **跨客户端全程实时观测**。表中“支持”描述当前代码入口，不代表所有版本、模式和账号均可触发。模型可用、能登录、能恢复会话、能观测和能答复分别判定。

## 现有数据如何接入

| 现有能力 | 直接复用 | 需补齐 |
|---|---|---|
| [项目订阅](127-project-subscriptions.md) 与 [索引绑定](../internal/live/subscriptions.go) | 按产品、资料库和原生线程去重。复用项目范围、安装校验、绑定、暂停和手动刷新 | 目录前台约 30 秒、后台约 5 分钟的刷新发现会话和标题变化。保留此节奏，独立建立状态通道。Fresh、Updated、可恢复性和归档状态都不能作为运行证据 |
| [执行记录](../internal/live/execution.go) 与 [结果回执](../internal/live/receipts.go) | 当前执行、命令绑定、原生轮次、版本、ExecutionChanged、ExecutionResult 和队列 | 成功提交事务后更新轻量投影，保留本轮身份和最后终态。结束时会清空当前执行标识，ready 也可能跟在失败或停止之后。排队命令和 Git、核验等结果不能覆盖对话轮次 |
| [阻塞决定](../internal/live/decision.go) 与 [原生请求](../internal/live/native_request.go) | Blocking、pending、submitted、请求修订、既有问题和权限控件 | 分开保存请求送达与执行继续证据，按原连接的本轮和请求校验。提问、方案、许可保持不同类型。只读观测端不能凭问题文字创建本地决定 |
| [宿主快照](../internal/live/store.go) 与 [前端订阅](../frontend/src/client/live.ts) | 现有订阅生命周期、按序读取、工作区隔离和取消 | ReadEvents 返回有变化的会话快照，可能携带完整消息，不是逐条协议日志。新增轻量投影游标，禁止每卡复制此读取循环。沿用[长会话优化](128-long-chat-input.md)隔离草稿和历史 |
| [待处理](../frontend/src/ui/InboxView.tsx) 与 [专注](../frontend/src/ui/Focus.tsx) | 原请求入口、全局提醒去重、原会话导航 | 台面按会话计数，全局按现有待办口径计数。外部只读等待不伪造全局可答复事项。多个台面共享一次状态变化 |

## 分适配器取证和验证顺序

以下上游版本是调研样本。上线按实际安装、协议协商和原实例授权逐项判断，不能据版本号直接打开功能。

### 1. Codex

- 复用 [protocol.go](../internal/live/protocol.go)、[engine.go](../internal/live/engine.go) 的 turn/start 应答、turn/started、item/agentMessage/delta 和 turn/completed。核对线程与轮次，采用现有成功、失败、中断归类。item/tool/requestUserInput 对应本地决定，serverRequest/resolved 只确认请求生命周期。
- [native_codex.go](../internal/live/native_codex.go) 已读取 active 并限制恢复，[目录发现](../internal/live/catalog_native.go) 没有把它作为持续状态保存。独立进程看到的 notLoaded 或 idle 无法证明另一个进程的结果。保留现有独立进程架构。
- 样本 [ThreadStatus](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/app-server-protocol/schema/typescript/v2/ThreadStatus.ts)、[ThreadActiveFlag](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/app-server-protocol/schema/typescript/v2/ThreadActiveFlag.ts)、[ServerNotification](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/app-server-protocol/schema/typescript/ServerNotification.ts)。对可见且可信的原实例，核实 thread/list 或 thread/read 轻量状态与 thread/status/changed 是否覆盖目标线程。active 表示活动，waitingOnUserInput 与 waitingOnApproval 分别提示提问和审批，systemError 标记异常。仅有标志时不能代答。验证 CLI、IDE、桌面分别记录，不能从其中一个推演另两个。

### 2. OpenCode

- [first_turn.go](../internal/live/first_turn.go) 按安装区分路径。[普通 CLI](../internal/live/opencode.go) 读取 run --pure --format json 的 sessionID、text、error、step_finish，再结合进程退出和既有校验认定结果。不能见一条 stop 就提前变绿。[ACP](../internal/live/adapter_turn.go) 按下述 ACP 规则处理。两条路径都没有通用交互答复入口。
- 优先试点用户明确选择、已在提供目标会话的可信本机服务。样本 [v1.19.6 SDK](https://github.com/anomalyco/opencode/blob/v1.19.6/packages/sdk/js/src/v2/gen/sdk.gen.ts) 有 GET /event、/session/status、/question、/permission。[状态定义](https://github.com/anomalyco/opencode/blob/ad33a19edc3df1b17e4fca1f4e4908e164eb238d/packages/schema/src/session-status-event.ts) 和 [事件流实现](https://github.com/anomalyco/opencode/blob/ad33a19edc3df1b17e4fca1f4e4908e164eb238d/packages/server/src/handlers/event.ts) 另取固定提交。必须在同一个实际版本验证接口组合及目录参数。
- 先建立 SSE 并缓存变更，再按同一工作区读取状态与待决集合。session.status 的 busy 记活动，retry 展示重试中，idle 仅表示空闲。有效问题或权限请求覆盖 busy。事件没有可靠顺序时按脏会话批量回读，不以缓存中的旧事件覆盖快照。终态需匹配该轮成功结果，缺失则显示空闲或待核实。无原服务时维持索引，另起 serve 无法证明当前任务状态。

### 3. DeepSeek Harness

- 复用 [ACP 适配](../internal/live/adapter_turn.go) 与 [ACP 传输](../internal/live/acp.go)。DSH 支持 close 时在本轮结束后刷写日志。当前通道未将开放式问题转入本地 Decision，不能把最后一段疑问句当作请求。
- [官方 Session Controller](https://github.com/deepseek-ai/deepseek-harness/blob/e018ed8b99eca2bef24dcd5299146e4e9ab002c4/packages/api/session-controller/README.md) 区分冷会话列表、历史、follow 和实时投影。它描述 Host/Client 接口，不保证已安装的 ACP CLI 暴露相同接口。
- 先证明原 Host 有正式只读访问、身份授权和精确的会话 Address。优先状态投影，必要时评估 follow 开场快照与连续序号，授权允许且不激活执行时才读。区分历史页、实时变化与断点回补，ready、受理和历史末条均不能单独证明正在执行。需要读取超出授权的正文或启动新 Host 时维持索引。

### 4. Antigravity

- [原生库](../internal/live/native_agy.go) 的 antigravity-cli 与 argus-history 配置、[Argus 专用运行环境](113-agent-setup.md) 的 argus-acp 必须区分。统一 Google 登录与 agy models 只证明相应身份和模型能力。
- 复用 ACP。仅将 [当前适配器](../internal/live/native_request.go) 实际接受的 elicitation/create 表单和专用环境允许的 session/request_permission 单次读取呈现为待处理。原生恢复路径只转交支持的表单，不能扩展授权。
- 依据 [ACP 文档](https://antigravity.google/docs/cli/acp/) 和 [已有验证](94-antigravity-acp.md)，在目标安装复核 initialize 的能力声明、原生 session/list 的身份与范围、是否有独立的跨客户端只读通知。未证明前限定为同步时间和状态未知。不监听内部数据库、日志或文件时间，不借 load 获取实时流。

### 5. ZCode

- [当前连接](../internal/live/zcode.go) 在创建或恢复后 session/subscribe，使用快照水位、session/event、连续 Seq、会话及轮次校验。session/send 只表示受理。turn.started、part.delta、turn.failed、turn.completed 提供运行和结果，保留当前对 success、cancelled 和响应内容的校验。interaction/requestUserInput 限定为已支持的单选问题。
- [原生列表](../internal/live/native_zcode.go) 已解析 Status，部分读取场景限制为 idle，索引未保留持续状态。先验证原服务列表状态的作用域、更新频率和语义，最多标为定时快照。
- [上游 subscribeSession](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/apps/zcode-cli/packages/bootstrap/src/zcode-protocol/server-operations.ts#L2266-L2286) 需要驻留记录，会写入交付方式和订阅标记。未证明无副作用及可解除之前，外部只读观测不调用它。只有官方提供独立安全读取路径时，才尝试从原端订阅和补齐序号。

### 三条 ACP 路径共用的规则

只处理当前连接已发出的 session/prompt。校验本地 execution 和原生 sessionId，按 session/update 中的 agent_message_chunk、tool_call 或 tool_call_update 更新进展。session/load 或 resume 回放不算新执行。按现有适配器的 end_turn、非空答复及收尾校验认定成功，cancelled 记停止。失联且可能已投递时保留待核实，禁止重发。当前连接的通知不代表另一个客户端也向这里广播。

## 状态归并与交互契约

### 观测能力和新鲜度

每个来源记录能力集合（列表、状态快照、事件、明确终态、结构化等待、本端答复）和作用域（安装、资料库、原服务实例、目录、线程、连接代次）。权限和连通性变更后重新核实。能力相互独立，例如可见 busy 不意味可见问题。

| 对用户的说明 | 证据 | 呈现和失效 |
|---|---|---|
| 实时 · Argus / 原客户端 | 宿主持有本轮执行或已验证的原实例事件源 | 连接有效才可显示实时。无文本时不能据此判定卡住。按协议保活或只读状态核对，连接中断立即停止实时动效 |
| 定时更新 · 上次核对时间 | 经验证的原实例只读状态查询 | 显示采样时刻，不能标为实时。建议前台 15 秒合并一次，后台暂停高频采样，恢复前台先重取。超过两次采样间隔降为待核实 |
| 仅同步会话 · 上次同步时间 | 无可信运行通道的目录行 | 显示状态未知，保留标题和来源。更新时间只作活动线索，不从目录推断三态 |
| 已暂停 / 待核实 | 用户暂停外部观测、断线、序号缺失或来源冲突 | 静态显示原因和上次可信记录，原端待办不可提交。恢复后先重新取得快照，不能照搬旧状态 |

实时源优先使用原连接生命周期。原端未提供可靠断线判断时，必须核实可用的保活或状态查询，否则降为快照或索引。观察到的时间、消息更新时间、等待起点分别记录。不得用本机接收时间对不同来源的业务事件强行排序。定时参数为拟定值，待 Windows 实测校准。

### 每个会话只投影一张卡

1. 宿主先解析会话身份和当前执行归属。已绑定索引与本地会话共用标识。不同资料库不按标题合并。Argus 正在执行时，以本轮 executionId 和已绑定的原生轮次为准。独立外部证据不得冲掉本地请求。两个来源确实发生并行且无法唯一归属时标明冲突并保留进入本地原会话的入口。
2. 同一来源仅接受当前连接代次和匹配轮次的递增修订。优先处理明确的新一轮，上一轮终态只留在历史中。重复事件无效果。终态落定后，迟到的片段不能重新点亮本轮。新外部活动使旧结果失去代表性时展示待核实，只有标题变化不能凭空创建任务。
3. 对同一轮，明确终态关闭已结束的阻塞。仍在进行的轮次先看尚有效的阻塞，再看实际执行。排队数量是附属信息。没有在跑的轮次时，有排队任务显示排队中。恢复等待模型时以调度器为准，不能计入等待用户。
4. 本端答复必须打开原会话，核验原请求、连接及修订。pending 允许按现有权限处理，submitted 禁止二次提交。delivered 或 resolved 不保证模型已继续。保留“等待回执”直到看到后续同轮进展、可靠的继续状态或直接终态。若明确已失效或无法确认，转为待核实，不自动重发。相同会话出现下一个阻塞时仍计一张等待卡。
5. 当前状态无法确认时不延用蓝色或绿色。最近一次明确成功在没有更新执行和矛盾证据时可标为“上轮已完成”，附结果时间和来源。仅索引或失去外部覆盖时，往次成功只作历史说明，不计入当前完成数。

| 展示分组 | 成立条件 | 对用户的承诺 |
|---|---|---|
| 等待回复 | 当前有效的结构化阻塞，或正在核实本次答复回执 | 区分问题、审批、许可、等待回执、需回原端。仅可答复请求启用原控件 |
| 进行中 | 当前可信执行生命周期内的启动、运行、重试或停止中 | 细分文案，停止中不提前标已停止 |
| 已完成 | 当前代表轮次有明确成功回执 | 仅表示此轮执行结束，不表示业务验收、代码合入或整批成功 |
| 其他 | 等待调度、空闲、失败、停止、中断、状态未知、已暂停或待核实 | 保留具体原因。失败和需核对项有可见提示和筛选，不藏在完成组。中性静态连接，无虚构进度 |

四组互斥，合计等于关联会话总数。画布只在确有第四组时增加对应入口。示例中 6 条包括 2 条明确完成、2 条运行、1 条等待和 1 条仅有索引，中心为 2/6，第四组为 1。跨台面共享状态。全局待处理只读既有数据，不与台面等待数做加减。

## 外部验证的最低证据

每个来源分别在原生端发起一次可识别的普通任务，保持 Argus 仅观察。对齐目标目录、原线程、原端状态时间、宿主收到时间和画布呈现时间。记录客户端类型、安装版本、授权方式、连接作用域、状态快照、事件顺序、可见等待类型和终态依据，保留脱敏时间线。支持提问时由原端答复并观察继续执行。确认原端没有新增线程、模型请求、焦点跳转或控制权变更。

- 能连续证明开始、运行、结束的字段逐项标明。只证实运行时仅开放运行提示，缺少成功证据不能填充完成数。没有提问能力时单列未支持，不要求伪造请求。
- 同一个 CLI 的隔离进程验证、Windows 登录态原生客户端、模拟协议回放和 V3 演示分列。已有 [SYNC 记录](127-project-subscriptions.md) 只覆盖其记载的范围。此次仅核对源代码与协议，未新增实机结论。
- 每项记录结论为已证实、仅快照、仅索引或待验证，并记录具体依据。外部能力不满足时可以交付真实的降级界面，不能把它标为实时观测通过。
