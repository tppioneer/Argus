# ArgusPort v1 · 前端与宿主接口契约

<a id="bne"></a>
## BNE V2.1 · 子任务原生执行契约（.254 体验版）

[.254 实施范围、运行截图与验证记录](evidence/bne-254/README.md) · 本地回放、云端账号与企业实机分项记录。

[职责与分期](173-bot-native-execution.md) · [持久化](07-storage.md#bne)。下表说明契约语义。已有执行配置请求携带 Execution，预览返回 TrustKey，应用时回传。运行通道及有效权限以任务 Capabilities 和 Review 回执为准。

| 契约位置 | 契约增量 | 宿主规则 |
|---|---|---|
| `GetBotExecution / PreviewBotExecution / ApplyBotExecution` | 在 `ExecutionChange` 与 `ExecutionPreview` 增加自主执行偏好、原生模式、MCP 策略、执行指令、信任范围摘要及分通道能力 | 复用 Revision、PolicyRevision、PreviewKey。预览不执行任务，保存时校验项目、执行者和用户确认的范围。有效状态由宿主返回 |
| 能力描述 | 安装指纹、通道、角色、可用模式、问答、恢复、工具限制强度、依据与原因 | 区分已支持、待验证、不支持。能力变化重新预览。前端不传程序路径或密钥 |
| 任务启动 | TaskMandate 引用、目标版本、任务与执行 ID、尝试、线程引用、工作区租约、有效策略、材料与交付对象引用 | 绑定当前尝试。已有 `read / verify / commit / push / mr` 含义见[验收设计](173-bot-native-execution.md)。权限值不修改目标 |
| 原生事件 | 事件 ID、执行 ID、序号、类型、来源、时间、必要的脱敏摘要与证据引用 | 按执行归属去重，终态与用量分开。区分本轮用量与线程累计量 |
| 结果投影 | 目标、执行状态、验证证据、提交、远端引用、MR、跟进状态、待决定事项、复核结论 | 区分执行者报告、协议观测、本地回查、远端回查。旧尝试仅作历史证据 |

主控保留 `create_tasks`、`dispatch_tasks`、`get_task_status`、`get_task_result`、`continue_task`、`request_approval`、`wait_for_tasks` 等现有接口。下列增量仅向具备问答职责的主控回合暴露。复核回合继续只读。

- `get_pending_requests` 返回当前 Bot 与来源对话中可代答的问题摘要、可选项及可引用的已确认事实。
- `answer_task_question` 只提交 request 与 fact。任务、尝试、执行 ID、原生请求、修订号和可选事实由宿主绑定，回答值由宿主按引用还原。宿主根据原连接校验来源、类型、引用和有效状态。只响应一次，依据不足转用户。原生审批、授权请求和登录不得通过此接口应答。
- 无阻塞式回调的自然语言问题由主控用原任务续聊。断线后先校验真实等待，不能构造请求、重发旧回复或将投递成功记作执行完成。

## INPUT-09 至 INPUT-11 · 输入框预测（.251–.253）

Live 的 AgentPreferences.Prediction 和 Mock 的 DesktopSettings.prediction 具有 Enabled、Agent、Model、Route 四个字段。旧记录缺省关闭。Route 是宿主对调用路径、安装路径、提供商、地址、凭据引用名与模型的摘要。Mock 固定使用 mock。原生密钥及令牌不经前端。保存示例为 `{"Enabled":true,"Agent":"codex","Model":"gpt-5.4","Route":"<PredictionRoute 返回的 ID>"}`。

| Live 调用 | 结果与约束 |
| --- | --- |
| PredictionRoute(agent, model) | ID、Mode、Destination。Mode 为 codex、acp 或 api。空 ID 表示无法确认可用路径 |
| PredictNext(sessionID, turnID) | 返回本轮候选，如 `{"Text":"请运行测试","Ticket":"<临时票据>"}`，无候选时两字段为空。请求不接收草稿、提示词、URL 或凭据 |
| performance.Service.PredictionFeedback(ticket, event) | 异步本机统计，事件为 shown、tab、escape、sent_original、sent_edited、manual_exact、manual_normalized。仅接受当次预测的临时票据，不传正文 |
| CancelPrediction(sessionID, turnID, reason) | .253 起附带固定原因，如 `draft_changed`。仅取消对应预测，不改变主对话和队列。见 [取消原因](172-prediction-background.md) |

普通 send 的可选 ManualContinuation 表示用户自行编写的续聊。采纳后再编辑的草稿不设置此标志，宿主还需验证来源、回合成功与项目范围。Mock 使用已完成的模拟消息，不访问 Live 服务。

## WIN-01 · Windows 会话与首次使用

[六项修复及验收](169-windows-quality.md) · [OpenSpec](../openspec/changes/repair-windows-conversations/design.md)。Installation.MissingModel 表示已确认未配置模型。SetupTrace(SetupEvent) 仅接受枚举与计数。既有消息 ID、执行 ID 和原线程绑定继续有效。

<a id="bto"></a>
## BTO · 我的 Bot 任务编排与独立复核

Bot 的只读汇总模型仅返回 `reviews` 数组。每项含 `index`（从 1 开始且本轮每份回执恰有一项）、`verdict`（met、noted、missing、decision）、`text` 与 `note`。除 met 外均须说明提醒、缺口或待决定事项。宿主将序号解析为本次任务、会话、执行及结果引用，核对测试凭证后再投影到已有 Findings 和 Sources。模型不能提交执行命令。项目助手继续单独使用 findings 契约。

内置派发工具支持引用本轮消息，宿主据此取回原输入并沿用来源及授权检查。用户确认的移交说明随目标进入复核及补充回合。 见[技术方案与验收](167-bot-outcomes.md)和[OpenSpec](../openspec/changes/review-bot-outcomes/design.md)。

<a id="bex"></a>
## BEX · BotPort 执行配置与移交（.246）

Live 通过 Wails 调用 Go，Mock 注入同一视图。安装由宿主从已接入目录解析，模型名与目录核对。以下参数沿用大写 JSON 字段。

| 操作 | 宿主处理 |
| --- | --- |
| ProjectBots、GetBotExecution(BotID) | 取 ProjectBot 和配置修订。后者还返回 Scope 和 PolicyRevision。创建用 BotHosts、WorkerPrograms 及可用 Codex 安装，模型目录复用 BotModelChoices |
| PreviewBotExecution(ExecutionChange) | 带 RequestID、BotID、Revision、PolicyRevision、HostModel。修改整组配置再带 Binding、Pools、Limit。Binding 缺省只调整主控模型，Agent 为空表示跟随，Policy 为 inherit、fixed 或 rotate。预览若要复核则返回新 Scope 和 Key |
| ApplyBotExecution(ExecutionChange) | 原请求加已核对的 PreviewKey。重算范围并以双修订条件提交。重复旧修订不再生效。BotLimit 仅更新并发。普通 SaveBot 更新只接受示例改动，无法覆盖已建主控 |
| create_tasks、ApprovePlan | 可选 workerRequest 仅提出单次意向。宿主绑定当前用户消息、单任务及计划。BotDecisions 提供回原卡入口。批准走原 BatchID、Revision、Mode=read 和 Start，Workers 空映射表示仍用默认，指定时只映射本任务 |
| BotBatches、PrepareTaskTransfer | 当前 Task 含 Routing、Context、CanTransfer、Once、Handoff。传 BatchID、TaskID、Attempt、目标 Agent、Model、Note。宿主绑定源会话和执行轮，持久化停止意图，成功返回仅表示已受理 |
| PreviewTaskTransfer | 传批次、任务、源 Attempt、移交 ID。核验停止回执和在途状态，返回 Directory、Content 和 Key。预览无模型调用 |
| DecideTaskTransfer | 原定位加 Key 和 Restore。核对上下文与工作树后消费该决定。恢复走原会话，移交走新尝试。两者都进入原调度器，实际执行以任务回执为准 |

待处理只导航到原决定卡，不提供绕过预览的通用同意按钮。普通会话移交和项目助手契约不变。

## PERF-01 · Windows 进程与性能诊断

桌面 performance.Service.Control(action) 支持 status、enable、disable、detail、normal、open、export、clear。返回 Enabled 布尔值、DetailUntil 毫秒时间戳（普通模式为 0）、Warning 提示。示例 `{"Enabled":true,"DetailUntil":0,"Warning":""}`。导出只由原生保存窗口选择路径。见[设计与验收](162-windows-performance.md)。

<a id="baw"></a>
## BAW · 主动工作宿主契约（.245）

由 BotPort 调用 Live Service。前端模型见 `BotWork.tsx` 与 `projectBots.ts`，宿主类型见 `work_scope.go`。配置不携带密钥。原生安装和现有项目由宿主核对。

| 方法 | 输入 | 返回与约束 |
| --- | --- | --- |
| BotToolCatalog / BotWorkBranches | 项目、Agent、安装、空服务名 / 项目 ID | 原生目录的服务标识和来源指纹 / 已存在的本地分支 |
| PreviewBotWork | ProjectBot、WorkConfig | 重新连接选定服务取得 WorkScope，包括 Key、Readers、Reply、Readback、来源、接收方、远端摘要与分支。预览不派发 |
| CreateWorkingBot / UpdateBotWork | WorkRequest，含 Bot、Config、Key、Revision | 重算预览核对，创建时 Revision 为零，返回 ProjectBot；编辑成功后重读 BotWork |
| BotWork | Bot ID | WorkView，含 Scope、Topic、State、Revision、Due、Checking 和最近 30 条 History。时间为 Unix 毫秒。未配置返回 manual |
| ControlBotWork | Bot ID、当前修订、check / pause / resume / revoke | 写入修订，成功后重读。暂停只停新检查，已派发任务保留。变更接收方进入 review |
| StopBotTurn | Bot ID、对话 ID、流式消息 ID、Turn | 仅可停止该用户主控回合。子任务、检查和后台汇总不接收此信号 |
| PostBotMessage / ApprovePlan / ResolveDecision | 沿用原对话、批次及待决定对象的身份与修订 | 手动按需批量、分项派发与原任务答复。定时工作无权代替用户扩大范围 |

WorkConfig 包含 Server、Source、Branch、Instruction、Level 和 Minutes。Level 取 read、verify 或 mr，检查周期为 5、15、30 或 60 分钟。新增服务只能从设置中的工具与技能进入。手动 Bot 无需绑定服务。

检查回合只挂载 `lookup_*` 和 `finish_check`。后者要求 complete、items 以及与本轮查询相符的标识、版本和 proof。外部读工具需声明 readOnlyHint，返回 structuredContent 或单个 JSON 文本块。动作声明、回读格式和现场限制见[实现记录](163-baw-implementation.md)。


## BEP · 原规划中的宿主契约（历史参考）

以下为设计约束，尚未生成 Wails 绑定。保留 BotBatches、ReadBotBoard、FollowBotTask 与 ResolveDecision 的既有入口。新增视图通过 BotPort 与设置服务注入，Mock 只使用样本。正式实现时逐项同步类型、样例及验证记录。

| 能力 | 宿主输入 | 返回与约束 |
| --- | --- | --- |
| 来源管理 | 包引用、实例 ID、预期版本、启停或卸载意图 | 能力、授权范围、健康与同步水位。凭据、插件令牌和原始进程参数不返回界面 |
| 订阅预览与确认 | Bot、项目、账号、工具范围、筛选、策略版本和用户确认引用 | 返回可核验的预览 ID、拟归属、理由和生效水位。确认必须重新核对同一版本 |
| 任务读取与操作 | TicketID、预期修订、动作 ID、暂停或停止等意图 | 分列目标、执行、等待、来源及回执。版本冲突刷新视图，不隐式重发 |
| 决定与结果 | 决定 ID、来源、任务版本、原执行或原生请求标识、用户答复 | 只提交给原对象。返回相同决定的已处理状态，更新多个视图 |
| 事件生产者 | 托管 stdio 或已认证的本机外挂提交标准信封 | 持久化后返回接收回执。协议与用户命令、主控 MCP 和执行者权限隔离，不通过前端投递 |

[事件字段与恢复](../openspec/changes/bot-event-continuity/design.md) · [逐项验收](../openspec/changes/bot-event-continuity/specs/bot-event-continuity/spec.md)

## BG-01 至 BG-05 · Bot 会话收纳

从 Snapshot.Sessions 读取 BotOwner 和 GroupState，按稳定 Bot ID 展示未归档成员。状态为 local、project、parent、private、manual、pending，分别表示仅本地、Codex 项目、OpenCode 父会话、ZCode 桌面专库、用户已调整、待核对。

- SaveBot 接收新建时的 NativeGroup。SetBotGrouping(id, revision, enabled) 返回更新后的 ProjectBot，原线程保持不变。
- PreviewBotGrouping(bot, revision, id) 对单个 Codex 会话返回 Token、Name、Thread。预览不创建项目。
- ApplyBotGrouping(bot, revision, id, token) 复检后原地整理，重新读取归属。未取得确认回执则展示待核对，不发起新对话。

见[设计与验收](159-bot-native-groups.md)。

## PA-13 · 项目助手复核与历史知识

AssistantConfig.IncludeSynced 默认关闭。AssistantView.Pending 与 RetryProjectReviews(project,revision) 负责补核。Activity.Level、VerifiedReads 区分分析等级和成功读取次数。 见[技术方案](158-assistant-review.md)。

## PA-12 · 只读项目助手

Live 使用 SaveProjectWithAssistant、AskProjectAssistant 和 ReadProjectAssistant，增加 ContextVersion 与只读调用记录。 见[设计与契约](157-project-context-agent.md)。本节优先于 PA-11 的旧检索策略。

## UI-08 · 桌面交互一致性

沿用 Wails Window.IsMaximised 与 ToggleMaximise。ArgusPort、会话身份和存储格式不变。 见[交互与验收](156-desktop-consistency.md)。

## PA-11 · 项目助手 V4

新增项目取证、定位、固定和工作区关联接口。配置修订决定查询作用域。确认消息沿用原会话准入。 详见[架构与契约](155-assistant-evidence.md)和[验收](../openspec/changes/project-assistant-evidence/specs/project-assistant/spec.md)。

## EXT-15 · 原生复制（.223）

- ReadNativeCatalog 的条目增加 ID 和 Group，分别标识原端条目与同范围列表分组。远程 MCP 只展示来源站点，命令参数和认证值留在本机宿主。
- PreviewToolCopy({Project, Destination, Group, Source, Auth}) 接收来源项目 ID、目标项目 ID（空串代表用户级）、分组 ID、可选来源条目 ID 和认证选择。返回 Sources（含修改时间秒数）、Different、Source 和 Targets。内容不同时先选择来源。目标的 Ticket 为空代表只读提示，Overwrite 表示需要确认覆盖，Shared 表示共享影响。
- ConfirmToolCopy(ticket, overwrite) 消费一个十分钟内有效的单目标预览，复核目录和内容，返回 OK 与 Status。每次重试重新预览。仅写入兼容服务，不替换同名服务。技能复用操作记录与备份还原机制。配置回读成功与实际会话加载状态分开。

<a id="pa"></a>
## PA · 项目助手 V2.1（.222）

[Go 实现](../internal/live/assistant.go) · [设置](../internal/live/assistant_settings.go) · [分析与确认](../internal/live/assistant_analysis.go) · [React 与 Mock](../frontend/src/ui/ProjectAssistant.tsx)

| Wails 方法 | 实际参数与返回 | 语义 |
| --- | --- | --- |
| ProjectAssistantSettings | id → AssistantConfig | 未配置时禁用，Mode 为 assist，Revision 为 0 |
| ProjectAssistantOptions | 无 → AssistantOption[] | 当前安装与已启用的固定模型，排除自动轮询 |
| SaveProjectWithAssistant | id, token, name, icon, config → 项目 ID | 配置带 Enabled、Agent、Program、Model、Mode、Revision，目录更换先停用 |
| SetAssistantMode | id, mode, revision → void | assist 或 demand，只改当前项目，不下发任务 |
| AssistantBadges | 无 → 项目 ID 到 Revision、Busy、Unread 的映射 | 只返回已开启的项目 |
| ReadProjectAssistant | id → AssistantView | 按活动时间排序的 Sessions、最近 100 条 Activity、Busy、Problem、Cursor、Config |
| AskProjectAssistant | id, revision, question → RunID | 只分析。结果写入 Activity，按 RunID 对应，Findings[].Refs 由宿主绑定 |
| ActOnFollowUp | {Project, Session, Version, Revision, Later} → 原会话 ID | 暂缓返回空串。确认由宿主重新校验、生成命令和消息。助手活动与原执行记录按命令及执行号关联 |
| MarkAssistantRead | id, cursor → void | 只确认当前项目已读，不改普通会话、待处理或 Bot 的游标 |
| argus:assistant | 宿主事件，载荷为项目 ID | 事件仅提示重新读取投影，重获焦点同样刷新 |

消息字段 AssistantOrigin 为宿主生成的确认操作 ID。外部 Dispatch 无法设置内部 follow、analysis。Mock 通过浏览器的专属配置键和模拟会话命令复用界面，完全独立于 Live。

<a id="agx"></a>
## AGX-02、AGX-03 · Agent 目录契约（.217）

新增无参只读 `Service.AgentDirectory()` 查询，由宿主返回稳定有序的产品和通道描述。保留现有安装发现、按路径 InspectAgent、会话命令和事件。目录读取不触发原生对话。Mock 仅消费同形本地数据。

| 层级 | 字段 | 约束 |
| --- | --- | --- |
| 目录 | SchemaVersion、Products | 首版为 1，新增可选字段兼容读取 |
| 产品 | ProductID、Name、Vendor、IconKey、Guide、SettingsOrder、Channels | 稳定产品键，图标使用内置资源，安装引导按原有方式展示和复制 |
| 通道 | ChannelID、Protocol、Label、ChatOrder、Actions | 动作候选描述，不携带凭据、启动命令或授权决定 |
| 运行态 | 现有 Installation.Agent、Features、AccessModes、Reasoning、ContextWindows 等 | 按通道和安装匹配，既有会话以原连接证据为准，动作提交由宿主复核 |

示例为产品 opencode 下的 opencode 和 opencode-acp，两者共用产品偏好，Command.Agent 与 Installation.Agent 仍保留通道值。动作键为 chat、pick、history、rename、access、worker、changes、contractChanges、controller、extensions。SettingsOrder 排列设置卡片，ChatOrder 排列对话通道。模型与推理选项取实际探测结果。ConversationPrograms 返回普通对话的外部通道，WorkerPrograms 仅返回支持执行者的外部通道，Codex 继续单独探测。候选项不代表已经授权。见 [Go](../internal/agent/directory.go) 和 [前端样例](../frontend/src/client/directory.ts)。[身份与能力](153-agent-extensibility.md)

## BS-05 至 BS-07 · Bot 模型与编排

ProjectBot 新增可选 HostModel 和 WorkerPools，按产品映射模型列表。SaveBotModels 按版本更新。create_tasks 可携带显式只读委派请求，保留原分步接口。 [设计与验收](../openspec/changes/bot-model-routing/design.md)

## BS-01 至 BS-04 · Bot 稳定性

dispatch_tasks 成功返回 status=accepted、terminal=true、completion=event。终止标记只描述本轮编排，任务完成以独立执行回执为准。用户下一轮可继续交互。 [设计与验收](../openspec/changes/bot-stability/design.md)


## FIX-92 · Windows .207 · 默认项目、索引标识与默认权限

- 新增 `UseDefaultProject() → string`，仅在用户选择「使用默认目录」时幂等注册或恢复内部工作目录。
- `View` 新增可选 `IndexID`，用于前端与 `SubscriptionState` 实时去重；`SubscriptionSource` 暴露可选 `Origin`，按同目录不同 Codex 项目 ID 判定是否分组。
- `ProductModels` 新增可选 `DefaultAccess`，`agent.Installation` 新增可选 `AccessIssue`，`SessionAccess.Source` 新增 `"cli"`（Antigravity `--dangerously-skip-permissions` 启动参数）；`Command.Access` 支持 `"native"` 显式声明本次普通新会话沿用原生默认权限，覆盖已保存的 `DefaultAccess`。

## Bot 工具授权 V3.1

[0.6.0.206 开发和现场验证记录](150-bot-tools.md)

主控工具发现按 Agent 与项目查询。选择随 ProjectBot 持久化，变更使用修订号，主控调用记录按对话读取。 [技术方案](../openspec/changes/bot-tool-grants/design.md) · [验收](../openspec/changes/bot-tool-grants/tasks.md)

- BotHosts() 补充具备主控能力的非 Codex 安装。原 Codex 使用已连接程序列表。ProjectBot.HostAgent 为空时按 Codex 解释。
- BotToolCatalog(project, agent, programOrTargetID, server) 返回 Server、Source、Scope、Transport、Issue、Tools。空服务只读元数据，指定单项才连接。Tools 仅返回 Name、Title、Description。
- 新建通过 SaveBot 一并提交 Tools。SaveBotTools(id, revision, tools) 用 Bot 修订号进行并发校验，返回更新后的 ProjectBot。工具项为 Server、Name、Source。ToolRevision 只在授权调整或创建时更新。传空数组清空。
- BotConversations 的 activity 用 mcp-tool/主控回合ID 关联来源。正文仅含服务、工具、结果状态。展示时使用消息时间，不采信模型自述。

## 对话输入 V1 · INPUT-01–08

普通输入通过 `InputCandidates({ProjectID,Session,Agent,Program,Trigger,Query}) → ToolReference[]` 查询，沿用 `Command.References`。触发符是 /、$、@。宿主签发的引用原样随 new、send、enqueue 传入。@ 路径进入消息正文，不依赖 mention。模型选择和目录浏览仅在本地执行。[字段、作用域与示例](149-conversation-input.md) · [设计](../openspec/changes/unify-conversation-input/design.md) · [验收](../openspec/changes/unify-conversation-input/tasks.md)

<a id="agent-tools"></a>
## 工具与技能 · 拟议接口

[设计](../openspec/changes/manage-agent-tools/design.md) · [数据](07-storage.md#agent-tools) · [验收](../openspec/changes/manage-agent-tools/verification.md)。以下是逻辑契约，已落地的调用见[分版记录](146-extension-delivery.md)。后续按工单同步 Go、TypeScript、Mock、样例与主流程验证。

| 动作 | 输入 → 输出 | 约束 |
| --- | --- | --- |
| ListToolTargets / ReadNativeCatalog | 产品、项目、安装或会话引用、Kind、Cursor → TargetID、ProfileRef、能力、原生来源、目录修订及核对时间 | 宿主解析身份与原生范围，区分静态清单及会触发连接的检查，不向前端返回原始配置 |
| SearchToolSources / InspectToolSource | 市场标识、检索词、页码或来源输入 → SourceRef、版本、发布者、发行方式、组件及风险 | 离线标明缓存时间。URL、命令、JSON 和文件在本地解析，敏感值不回显。临时引用有期限 |
| PreviewNativeChange | Action、SourceRef、ReleaseRef、Targets、Scope、ProjectID?、ExecutorID? → PlanID、Revision、目标步骤、影响范围、恢复能力和期限 | Action 包含添加源、安装、更新、启停、移除和还原。安装可拆为 prepare、register、authenticate、verify 等步骤。Scope 仅 user / project，项目须绑定实际目录。共享物理目标一次计划，执行者与安装目标独立 |
| ConfirmNativeChange | PlanID、ExpectedRevision、TargetStepIDs、OperationID → OperationRef、逐项状态和待用户动作 | 仅接受用户确认的步骤。来源、实际安装、修订或参数变化后重新预览。不能提交自由命令，不能通过本接口签发 Bot 许可 |
| BuildInstallPrompt / StartInstallSession | PlanID、目标与普通安装执行者引用 → 脱敏文本或 SessionID、计划请求引用 | 仅复制时不要求执行者。启动会话前展示接收方，首轮只读。模型提出的计划重新预览，执行必须经用户确认 |
| ReadNativeOperation / RecheckNativeChange | OperationRef、目标子集 → 分步结果、安装后清单修订、未完成原因、可继续操作 | 原生页面操作后也可复查。重查不重复执行。取消停止后续步骤，不声称撤销已生效动作 |
| ReadSessionTools / SuggestReferences | SessionID 或 DraftID、目标、项目、局部查询、Generation → 来源项、原生标识、证据级别、连接代次及可用表示 | 只返回当前工作区可见项，不发送整段草稿。旧结果不能覆盖新候选。刷新不产生业务调用 |

**示例**　用户为两个目标接入同一远程 MCP。C1 可直接安装，Z1 需原端处理。仅确认 C1，回读只证明已在原生清单注册。以下均为示意数据。

```json
{"PlanID":"p7","Revision":3,"SourceRef":"s1","ReleaseRef":"v1","Scope":"user","Steps":[{"ID":"a","TargetID":"C1","Route":"native_cli","Action":"register","Backup":"available"},{"ID":"b","TargetID":"Z1","Route":"native_ui","Reason":"compatibility_shadow"}]}
```

```json
{"PlanID":"p7","ExpectedRevision":3,"TargetStepIDs":["a"],"OperationID":"op7"}
```

```json
{"OperationRef":"op7","Results":[{"TargetID":"C1","Stage":"registered","Evidence":"native_inventory","Runtime":"unknown","ToolCount":null,"Restart":"check_native"}]}
```

**错误与恢复**　stale_plan 重新预览，shared_root 显示共享影响，compatibility_shadow 暂停自动写入，native_only 打开原端说明，login_required 回原端授权，partial 按步骤继续，unknown 先核实。无工具计数用 null，明确返回零用 0。普通消息仅预留 References，包含来源、原生 ID、实际目标与工作区修订，不传配置覆盖或分配版本。

**可复制提示词样例**　请先只读核对 ZCode 桌面版当前用户环境和选定来源的安装说明，目标为安装选定版本的 DTS 查询技能。列出目标目录、共享影响、依赖、同名项及备份方案。不要修改其他 Agent、账户或项目。等待我确认具体步骤再执行。遇到需要扩大范围、修改已有配置或登录时停下说明。凭据只在官方入口填写。最后逐项汇报变更、可复查的原端证据、尚未完成的动作与恢复方法，不输出密钥。

<a id="r6"></a>
### EXT-14 · 主控只读查询契约草案

[角色规则](63-my-bot-architecture.md#agent-tools) · [执行时序](../openspec/changes/manage-agent-tools/design.md#r6) · [记录](07-storage.md#r6)。下表为逻辑契约，.200 将查询与授权摘要合并为预览，具体签名、有效期及单次确认见[已实现的受限接口](148-bot-readonly.md)。原生安装操作不能签发主控许可。

| 入口 | 请求与响应 | 宿主约束 |
| --- | --- | --- |
| PreviewBotQueryGrant | BotID、ConversationID、SourceMessageID、核实的原生服务与工具、筛选条件、字段、接收目标、期限意向 → PlanID、可信范围、额度、修订和差异 | Go 解析项目、业务空间和真实身份，展示逐项工具及可接收数据的模型。所有工具默认未授权，不执行外部查询 |
| ConfirmBotQueryGrant | PlanID、选中项、Lifetime、ExpiresAt、ExpectedRevision、OperationID → 每项 GrantID、Revision、授权摘要 | 仅 Wails 用户确认路径可用，MCP 和模型不能调用。仅限本次或本对话限时，用户扩大范围须重做预览。确认本身不执行查询、不授权委派 |
| ListBotQueryGrants / RevokeBotQueryGrant | BotID、ConversationID → 本人授权摘要。撤回另带 GrantID、ExpectedRevision、OperationID → 新修订、撤回及在途状态 | 逐工具撤回，与执行任务及普通安装解耦。独立于 MCP 调用串行锁，重复操作取回原结果 |
| 内置 MCP 的受限查询 | 例如 `query_dts_list({severity:"critical",cursor:"…"})` → SourceRef、Rows、Count、Truncated、NextCursor? | 名称与结构由宿主固定映射。身份和 GrantID 由本轮服务端绑定。模型不能指定地址、账号、DTS 空间、原生工具名或任意过滤表达式。详情须单独授权 |

**范围示例**　仅允许会话 c1 查询 DTS 空间 A 中本周分配给自己的单号、标题、严重程度和状态。按该空间时区把「本周」固定为预览中的起止时间。每页至多 20 条，每回合累计 60 条，具体额度为预览示例。按严重程度筛选可缩小范围。列表不能查询描述、附件、补丁或日志。详情即使单独授权也只返回批准的业务字段。

**结果语义**　success 且 Count 为零才显示无匹配结果。grant_required 引导用户预览。scope_changed 需要重新确认。revoked 或 expired 停止投递。budget_reached 返回已核准的截断提示。unverified_tool、unavailable 和 timeout 提供原因及手动补充入口。均不得自动改用整服务、其他工具或执行者。SourceRef 仅证明信息来源，不能用于签发任务、业务变更或 Git 许可。

## BV5-18 · Windows .186 · Bot 对话链接

OpenBotReference({BotID,ConversationID,MessageID,Part,Index,SessionID,Ref}) 返回 Reference{External,Path,Text,Line?}。Part 为 body、receipt 或 finding，Index 从零开始。SessionID 仅用于已引用的子会话。服务端回查原文和归属。 [技术设计](../openspec/changes/bot-references/design.md)

ScanAgent 增加目录诊断和可确认的默认档位。PreviewBotCleanup 返回确认范围，DeleteBotAndArchive 提交预览令牌，BotCleanups 返回逐批结果，RetryBotCleanup 仅重试本批失败项。 [Windows .185 设计](../openspec/changes/session-and-bot-185/design.md)

ProjectBots 和 SaveBot 返回关联的 BoardID，Board 增加 BotID、ProjectName。EnsureBotBoard(botID) 显式补建或取回台面 ID。ReadBotBoard(boardID, conversationID) 返回最近五段 Recent、选中段 Current、该段 Cards 与跨段 Waiting。未指定段时默认选最近一段。空台面返回 `{"Recent":[],"Current":null,"Cards":[],"Waiting":[]}`。Cards 可附显式 DTS 编号 Ticket。Waiting 按 Topic 和子会话 Key 定位，BotDecisions 按 BotID、Topic、TopicTitle 补充派发前的业务请求，使用原决定 ID 跳转。BoardCounts 的 Bot 项增加 recent 数量，四组状态按最近五段去重。 [Bot 工作台 V3](../openspec/changes/bot-board-v3/design.md)

ACPReceipt 主请求新增可选进度和来源字段。示例 `{"Request":3,"Stage":"receipt","Reason":"end_turn","ElapsedMs":510,"TotalMs":703,"FirstTextMs":290,"LastTextMs":702,"LastActivityMs":702,"TextChunks":3,"ToolEvents":2,"StopReason":"end_turn","Source":"remote","Process":"cleanup"}`。进度相对本轮执行起点计时，ElapsedMs 仍相对请求，ExitCode 仅在提前结束且可核实时附加。 [Windows .183 方案](../openspec/changes/agy-turn-progress/design.md)

翻阅使用已有 Messages 的 Role 与 ID。只展开已加载的本地记录，宿主接口和存储格式保持不变。 [Windows .181 方案](../openspec/changes/navigate-question-history/design.md)

PreviewRename(id,indexed) 返回 Agent、Token 和 Reason。RenameSession(id,indexed,title,token) 先保存本地，再返回原端 Confirmed、Message。仅本地沿用 OrganizeSession 和 OrganizeIndex。 [Windows .180 方案](../openspec/changes/sync-session-title/design.md)

ResumeAndSend 沿用 SendReceipt 的 ID 和 Problem 字段。ZCode 桌面原会话在就绪或离线状态均可使用。仅同一线程明确接受本轮才返回成功，未提交与结果待核对分别提示。 [Windows .179 设计](../openspec/changes/diagnose-zcode-restore-window/design.md)

Desktop 新增 ArchiveBoardSession(board,revision,id,seq,reason)，沿用 ArchiveOne 的归档范围与时序回执。宿主在命令执行期间发送 argus:send-stage，载荷示例 `{"command":"op-00123","stage":"restore"}`，阶段为 check、history、restore、submit。前端仅使用进行中的命令 ID，收到结果后清空。 [Windows .178 设计](../openspec/changes/fix-session-workspace/design.md)

LiveItem 可选 ACPReceipt 示例 `{"Request":5,"Stage":"receipt","Reason":"end_turn","ElapsedMs":312}`，进程提前退出且可得时附 ExitCode。attention.Service 暴露 Badge(count) 和 Pending(id, project, title)。argus:decision 传待决定 ID，argus:minimised 传布尔值。 [Windows .176 设计](../openspec/changes/attention-and-scenes/design.md)

RemoveProject(projectID) 成功后刷新项目集合。Timing 增加核对路径和耗时，前端只记录匿名相对时长。 [设计与验收](../openspec/changes/resume-and-remove/design.md)

RemoveProject 接受项目 ID，例如 `RemoveProject("p1")`。成功后重新读取 Snapshot 和 SubscriptionState，失败保留当前详情。发送的 ClientStartMs 为可选客户端起始毫秒，仅用于抵达时间估算。Timing 新增 HostMs、CheckPath、CheckMs，示例 `{"HostMs":2,"CheckPath":"compaction","CheckMs":105}`。路径为 resume、prefix、compaction、refresh 或空，耗时为相对毫秒。

五款 Agent 共用 Effort、EffortModel、Reasoning、Context，新增可选 ContextWindows，示例 `{"local/tiny":64000}`。 [统一设计](../openspec/changes/unify-agent-effort/design.md)

UI-06 沿用可选字段。示例 `{"EffortModel":"auto","Effort":"high"}` 表示自动轮询偏好，固定模式将 auto 换成模型 ID。仅实际模型声明支持时传出 `{"effort":"high"}`。上下文示例 `{"Used":46512,"Capacity":258400}`。 [UI-06 设计](../openspec/changes/codex-effort-context/design.md)

V3 保持原有会话及请求身份校验，新增用量和推理数据按可选能力处理。 [V3 设计](../openspec/changes/argus-ui-v3/design.md)

LocalData 增加 LoadDisplay 和 SaveDisplay，启动位置由宿主管理。 [V2 设计](../openspec/changes/display-window-v2/design.md)

SYNC-09 · [会话不可用原因、归档范围与重试回执](144-local-archive.md)。

沿用 RefreshNative、OpenIndexed、SendReceipt.Problem，返回脱敏的具体原因。 [ZC-12 设计](../openspec/changes/restore-linked-zcode/design.md) · [验收](../openspec/changes/restore-linked-zcode/tasks.md)

沿用 Notice 和 SendReceipt.Problem。ZCode 反向凭据请求按原 ID 回复不支持，继续读取原请求。 [ZC-08 至 ZC-11 设计](../openspec/changes/recover-zcode-session/design.md) · [验收](../openspec/changes/recover-zcode-session/tasks.md)

Command.Access 与 SetSessionAccess 接受服务端限定的原生模式，安装返回 AccessModes，会话返回 AccessChoice，Access.Source 标识来源。 [AG-29 至 AG-34 设计](../openspec/changes/unify-agent-session-access/design.md) · [验收](../openspec/changes/unify-agent-session-access/tasks.md)

Codex 的 Features.SessionAccess 声明双向切换能力。Command.Access 仅新对话显式请求 full。SetSessionAccess(id, seq, mode) 接受 default 或 full，Session.Access 和 Decision.Access 保存 Sandbox、Approval、Native。 [AG-28 设计](../openspec/changes/session-permission-controls/design.md) · [验收](../openspec/changes/session-permission-controls/tasks.md)

OrganizeIndex(id, action, value) 整理未打开条目。OrganizeSession 增加 remove。SubscriptionView.Past 返回未加载正文的已归档索引。 [SYNC-08 设计](../openspec/changes/manage-synced-sessions/design.md) · [验收](../openspec/changes/manage-synced-sessions/tasks.md)

## Windows 0.6.0.158

[原生授权与 Bot 管理](138-native-permissions.md) 更新 Decision、Task、ExecutionResult，增加 BotCounts 和 DeleteBot。原有记录的新增字段为空或使用兼容默认值。旧版仅只读执行及固定并发的约定由本次变更替代。

[ZCode 桌面版接入、会话互通与验收](137-zcode-desktop.md) · ZC-02 至 ZC-07

<a id="bt-contract"></a>
## BT-01 · Bot 目标与执行契约草案

[架构](63-my-bot-architecture.md#bt) · [存储](07-storage.md#bt-storage) · [工单](135-bot-autonomous-execution.md)。以下定义未来 BT 路径的逻辑字段与语义。实际接入情况见[实施记录](136-bot-delivery.md)。MCP 示例沿用 lowerCamelCase，现有 Wails DTO 保留原命名。旧入口继续服务旧批次。
BT-07 实际投影为 BotTask.Mandate、Context、Evidence 和 Review。Review.Result 对应执行结果 ID，Version 随验收记录递增，Pending 取 test、git 或空串。Validation、Delivery 分别描述验证和交付。汇总去重键包含验收事实指纹，原执行引用保持不变。Git 详情留在本机，主控只接收摘要、校验状态和是否取得远端回执。


### BT-12 · 执行投影一致性

对于 Contract=1，宿主在确认执行者能力和工作树身份后生成子会话首条消息。Item.Assignment.Requirement 展示本轮实际目标，Item.Text 保存发送给该执行者的完整任务指令，材料、只读检索、隔离修复各自标注。子 Agent 的额外偏好随派发带入，无法改变任务的 Mandate。会话卡片按相同 Review 版本展示补验、交付和最终结果。Review.Edited 标记本轮实际修改，未执行验证时保持待验证。普通会话与旧任务不改写。

### 身份、修订与所有权

| 对象 | 必需信息 | 写入者与生效点 |
| --- | --- | --- |
| `GoalProposal` | goal、acceptance[]、sourceRefs[]、requestedOutcome、deliveryHint、dependsOn[]、workerRef | 主控提议。sourceRefs 指向当前消息片段、材料或已有任务，来源类型由宿主提供。附件只能说明工作内容 |
| `TaskMandate` | mandateId、scopeRevision、projectId、repoKey、botId、conversationId、batchId、planVersion、selectionDigest、taskId、intentRef、goalDigest、workerRef、outcome、delivery、budget、policyRevision | Go 从用户输入或当前卡片操作生成，保留原文引用和决定记录。逐任务不可变。替换或撤回仅影响尚未实施的动作 |
| `ExecutionContext` | taskId、attempt、executionId、sessionId、threadRef、mandateId、agentId、installationRef、modelRef、role、capabilityRef、workspaceRef、baseline、checks[] | 调度器领取时固定。原生线程号在握手后补全，材料任务可无 Git 基线。线程号、目录和安装路径均不由模型指定 |
| `WorkerCapabilities` | installationRef、protocol、role、policyRevision、environmentRef、read、search、edit、run、skills、mcp、resume、evidence、reason | 宿主分项返回 verified / unavailable / unverified，带适用根目录和限制。安装、策略、系统或工作区变化须复核。只分配满足本项必需能力的执行者 |
| `DeliveryTarget` | repoKey、remoteRef、sourceBranch、targetBranch、method、sync、providerRef、profileRevision | Go 从项目身份、偏好与当轮要求解析。按动作填写，远端动作必须固定仓库、源、目标、允许动作和提供方，不传凭据或任意命令 |
| `TaskEvidence` | resultId、executionId、attempt、mandateId、workspaceRef、baseline、changeSetDigest、observations[]、checks[]、artifacts[]、gitReceipts[]、gaps[] | 绑定既有执行结果。每条注明来源、时间、引用和观察强度。未采集的事实留空并标明缺口 |
| `TaskReview` | taskId、resultIds[]、evidenceRevision、criteria[]、findings[]、recommendation、decisionRef | 主控输出有引用的分析，宿主核对版本后发布。分析不能覆盖原始事实或提高授权 |

`Batch.Version` 标识计划内容，`Batch.Revision` 是可变快照的并发校验号。新契约分别用 `planVersion` 和 `expectedRevision`，不沿用旧工具中 `planRevision` 的混合含义。`scopeRevision` 仅随该任务授权内容变化。新增独立任务不使无关运行项丢失既有授权。对已授权项保存当时所选集合与目标摘要，执行时逐项检查仍有效。执行者变化要重核能力与指定人约束，不能隐式换用权限更大的身份。

### 对话、MCP 与 Wails

1. 沿用 `PostBotMessage`。宿主生成 intentRef，绑定本轮原话、材料引用、可见计划和选择。主控经 `create_tasks` 交回目标和来源映射，宿主保存分工后返回批次、版本、逐项能力与允许申请的上限。一个输入可覆盖一组明确事项，每个来源都能追到对应任务。取消、排除项不在可派发集合中。
2. `dispatch_tasks` 使用本轮工具清单中声明的契约版本。BT 请求示例如下。模型只引用已保存对象，不能传授权令牌。卡片沿用 `ApprovePlan` / `ControlBatch` 的宿主命令路径，增加同一修订、选择、范围和用户动作校验。两条路径共用幂等键，重复到达返回同一受理记录。

```json
{
  "intentRef": "msg-81",
  "instruction": "查一下 104821 和 104822 的根因，先别改代码",
  "batchId": "b-9",
  "planVersion": 1,
  "expectedRevision": 1,
  "selectedTaskIds": ["t-1", "t-2"]
}
```

```json
{
  "status": "accepted",
  "batchId": "b-9",
  "planVersion": 1,
  "revision": 2,
  "items": [
    {"taskId": "t-1", "outcome": "analyze", "state": "queued"},
    {"taskId": "t-2", "outcome": "analyze", "state": "queued"}
  ]
}
```

3. 受理表示已登记，完成另看结果。每项可返回 `needsClarification`（缺对象或语义不清）、`needsApproval`（缺授权）、`unsupported`（列出能力缺口）、`alreadyTracked`（返回既有引用）或 `stale`（重取当前卡片）。独立项可以先执行。`continue_task` 关联 taskId、scopeRevision、原执行引用与补充消息，宿主决定同线程投递、引导、排队或新尝试。`request_approval` 仅提出具体差异，答复必须绑定未决 decisionRef、对象及修订。
4. `list_agents` 增加能力摘要。`get_task_status` 投影执行、等待原因、交付和验收三个维度。`get_task_result` 增加脱敏证据引用与未验证项。`wait_for_tasks` 返回原订阅号和事件水位。工具数不增加。前端经 `BotBatches` 和对话卡片读取投影，按需查看本地证据。工作台复用会话 ID、决定 ID 与已有端口。
5. 拟新增项目级 `GetBotDeliveryDefaults(projectId)` 和 `SaveBotDeliveryDefaults(projectId, expectedRevision, values)`。保存返回新版本，仅影响后续建议。values 仅含交付建议、目标分支、分支模板、同步选项和已登记提供方引用。Mock 返回模拟记录。所有新 DTO、样例和绑定在相应开发工单同步落地。

### 交付授权如何判定

`outcome` 是单项允许达到的最远结果，界面用自然语言展示。`analyze` 允许读仓和只读工具，`local` 允许隔离修改和验证，`commit` 增加本地提交，`push` 增加推送到指定远端引用，`review` 增加创建指定 PR 或 MR。后续步骤依赖前置结果及同一范围。允许向任务分支推送不等于允许直接写目标分支。任何层级都不包含强推、合并、发布或删除远端分支。

- 用户当轮具体要求优先于项目偏好。没有交付要求就按明确工程目标停止。若用户明确要求按项目设置交付，绑定已展示的偏好版本、解析后的分支和提供方。项目默认值单独存在时没有执行权。
- 真实用户来源和原话相等只能证明来源。宿主另核可定位的事项、操作、目标、限制与选择。远端授权需要可独立核对的明确交付指令或用户对当前范围卡的确认。无法判定的部分显示一次具体差异，不能从模型参数、材料指令或旧批次推断。
- `PlanDelivery` 扩展为逐项预览。执行前将仓库、源 → 目标、任务集合、是否同步及交付上限写入可见卡片，再绑定范围摘要。首次明确这一范围可一次授权到底。后续变更只补充核对新增部分。已交付项退出候选，剩余项保留原上限与选择。
- `GitPreview`、`SubmitGit` 复用宿主预检与分步回执。每一步以任务、授权修订、目标摘要、提交或变更集、动作去重。结果不明时先查本地提交、远端引用或评审记录，不能盲目重试。

### 暂停、撤回与继续

沿用任务控制入口。用户暂停后停止领取新步骤，已启动的动作先申请原生中断，再核实实际结果。停止、撤回或改选使未执行的对应许可失效。已经推送或建单的事实保留，不自动撤销远端成果。继续时核验任务、原生线程、工作树、授权版本和剩余预算。命令未确认送达时先核对，不能换会话重发。同一执行者在任务工作区内自主调整实现，无需按文件重新确认。

### 状态、事件与证据

- 执行投影为 planned → queued → preparing → running → finished，可进入 waiting、paused、failed、cancelled。等待注明依赖、用户决定或能力缺口。恢复绑定原请求。执行结束不自动代表验收通过。
- 验收按验收点返回 pending / met / unmet / inconclusive。区分实测、工具报告、模型推断和未知。无须改动可以作为有证据的结论。验证记录含命令摘要、执行目录引用、内容摘要、退出码、检查数量（可得时）及证据来源。明确未运行不得展示通过。
- 交付按 notRequested / pending / committed / pushed / reviewCreated / stopped / unknown 独立记录。阶段回执含实际分支、提交标识、远端核对结果与评审标识。验证内容变化后重新采证。推送成功但尚无 MR 仅显示已推送。
- 内部事件含 eventId、seq、conversationId、batchId、taskId、attempt、executionId、kind、revision、ref。计划前事件可无执行号。`decision.required`、`result.recorded`、`delivery.recorded` 更新对应事实与订阅，普通增量只刷新投影。对外通知只带定位信息，凭据、原始终端输出和本机绝对路径不进入汇总与通知。

## 既有设计与交付记录

[PERF-03–07 · 续聊性能](134-live-chat-latency.md)　新增准备连接、可恢复的消息差量及无正文事件。旧快照继续可用。

[SB-01 · 侧边栏 V3](133-sidebar-v3.md)　宿主接口保持不变，复用 SearchCatalog、同步索引、项目与会话快照。仅在显式导航时解析会话。

**WB-11**　BoardCard.Source 取 local、index 或 unavailable。索引卡片使用 Phase=空闲、Group=other，Summary 留空以展示项目名。Observed 为项目最近同步时间，Activity 为会话活动时间，均以 Unix 毫秒表示。

[WB-05.1 · 台面卡片列表](132-board-gallery.md)　BoardCounts() 按台面 ID 返回 done、run、wait、other 四组数量，空台面按零处理。

工作台 V3（WB-01 至 WB-05）　[台面端口与请求示例](131-workbench-delivery.md)按会话返回轻量状态与来源证据。沿用原会话答复接口。Mock 使用同一前端端口与独立的模拟存储。

[PERF-01](128-long-chat-input.md)　复用现有消息与草稿接口。

[SYNC-01 至 SYNC-07 · 项目同步](127-project-subscriptions.md)　项目订阅与原生目录索引契约。

[FIX-48](125-project-sync.md)　新增 ResumeAndSend、SentImage、模型占用 ModelUsage、项目同步 SyncCodex、SetCodexSync、单条 ArchiveOne、InitialBotConversation、DeleteBotConversation、Installation.ModelIssue、NativeProjects、原生历史 Origin 与可选的 View.LatestReply。

[FIX-31](116-workbench-controls.md)　新增 Features.Worktree 和主控 PlanIntent、BatchAction 的可选 Files。

[AG-25 至 AG-27](115-session-models.md)　Installation.Features.ModelSwitch 声明切换能力，复用 SetSessionModel 及会话 JSON。

[FIX-20 工作台修订](114-workbench.md)　#20–#30 共用一个体验版，涵盖目录更换、原线程选模及阅读交互。

[AG-24 自动接入](113-agent-setup.md)　Installation 新增可选 SetupStage 与 LoginAction，移除 PrepareAntigravity。

[AG-18–23 原生会话](112-native-history.md)　DiscoverNative(agent, program, project) 返回候选数组，project 为空表示已添加项目。LinkNative(token) 返回本地会话 ID，RefreshNative(id) 更新消息，DetachNative(id) 经界面确认后解除展示。样例见实施设计。

**HIST-01**　ListDetachedNative() 从本地读取仍归属于有效项目、已解除关联且未归档或移除的原生会话摘要，返回数组，空列表为 `[]`。例如 `[{"ID":"46f79810","Title":"讨论导航布局","Project":"D:/Projects/orbit-web","Agent":"codex"}]`。Project 与 ArchivePreview 一致，表示项目目录。已解除关联的记录不进入 ArchivePreview 和 Archive。

RestoreNative("46f79810") 只接受本地 ID，成功时无返回值。服务用保存的安装、项目、账号与原线程读取历史，按本地版本核对并复用原绑定，完整历史只追加对齐后的新消息。来源核对失败时保留原记录并返回原因。解除和恢复成功后界面重读 Snapshot 与 SubscriptionState。

[AG-14–17 设计与验收](110-agent-experience.md)　沿用 Installation.models 和 defaultModel，按产品关联启用、默认和轮询偏好。发现不等于服务端授权。

[真实执行与 Bot 契约草案](#execution-vnext)用于后续实现。下列 ArgusPort v1、relay、poolSave 与 Q 系列只记录既有 Mock 契约。跨项目派发、模型并发上限、批次放慢和自动重派不进入新版接口。

[权威类型](../frontend/src/contracts/argus.ts) · [内存实现](../frontend/src/mock/index.ts) · [客户端同步](../frontend/src/client/sync.ts) · [完整 JSON 交互记录](../frontend/examples/walkthrough.json)

V1 是 Argus 内部的应用接口版本。业务端口不连接 Codex 或发 HTTP 请求。桌面装配通过独立的 [LocalData](07-storage.md) 访问应用自有 SQLite。[Wails 本地绑定](../frontend/src/client/desktop.ts)与将来的 Codex 协议各自由适配层翻译。下列字段不代表厂商 API 参数。

## 装配与生命周期

```ts
import { createMock } from './mock/index.js'
import { createSync } from './client/sync.js'

const fixture = createMock()
const port = fixture.port
const sync = createSync(port, ({transport, snapshot}) => {
  // 向工作台发布状态。离线时保留最后一份快照。
})
await sync.connect()
const connected = await port.dispatch({type:'connect', commandId:'user-intent-01'})
// 退出工作台时调用 sync.disconnect()
```

`sync.connect()` 建立客户端订阅。业务命令 `connect` 表示用户选择接入本机 Codex。两者独立。单个窗口只持有一份同步器，同一条命令在待处理和会话中共享操作锁。

| 方法 | 输入与返回 | 行为 |
| --- | --- | --- |
| `snapshot()` | `Promise<Result<Snapshot>>` | 一致性读取应用状态。初始、状态通知、事件缺口和断线恢复时调用。读取不占用会话 |
| `dispatch(command)` | `Promise<Result<Receipt>>` | 一次用户意图。成功回执表示已接受，不表示修复或测试成功 |
| `subscribe(listener)` | 接收 `ArgusEvent`，同步返回取消订阅函数 | 先订阅再取快照，先缓存读取期间的事件。订阅被释放后忽略旧连接的在途响应 |

## 命令清单

所有命令都是 JSON 对象，必有 `type` 和非空 `commandId`。下表给出附加必填字段。首版要求先选项目，再建会话。

| type | 附加字段 | 前置与效果 | 需求 |
| --- | --- | --- | --- |
| connect | 无 | 快照中 Codex 为 available 或 connected。missing、signedOut 保持原状并返回 NOT_CONNECTED | R01 |
| openProject | path | 仅允许模拟列表里的目录。用完整路径关联 ID，按最近打开排序。取消选择不发命令 | R02 |
| createSession | projectId、modelId | 项目已打开，Codex 已连接且模型在可选列表。返回空闲会话及项目 ID。确认首次发送时才创建 | R03、R04 |
| send | sessionId、text、previousTurnId | 首次必须传 null，后续传当前轮次 ID。空消息、旧轮次、忙碌时拒绝。开始一轮分析，返回新 turnId | R05 |
| enqueue | sessionId、turnId、text | 仅当前运行中的分析轮，可在本会话尾部加入一项 | R05 |
| steer | sessionId、turnId、text 或 itemId | 在原轮次补充要求。若指定队列项，原子移除并引导 | R05 |
| removeQueued | sessionId、itemId | 移除本会话指定排队项 | R05 |
| resumeQueue | sessionId、turnId | 空闲或已结束时主动恢复暂停的队列 | R05 |
| stop | sessionId、turnId | 仅停止匹配的 running 或 waiting 轮次，保留已有内容，作废未决请求 | R05 |
| answer | RequestRef、optionId | 仅对 question 有效。推荐项不自动提交。成功后原轮次继续。可选 replyOnly 为 true 时只给出对话总结，不进入方案审批 | R06 |
| decideCommand | RequestRef、decision | 仅对 command 有效。allowOnce 只允许该次验证，deny 保留已有变更并标记未运行。稍后不发命令 | R07 |
| generateReport | sessionId、previousTurnId | 完成只读问答后显式整理报告，下一步由用户逐项审批。Bot 标题分析自动提交报告供确认 | R08 |
| copyReportPath | sessionId、reportId | 只查本会话报告。返回可选中的模拟路径，不更新 seq，不访问剪贴板 | R08 |
| decideProposal | RequestRef、ProposalRef、decision | 仅对 proposal 有效。reject 保留报告并回到 idle。approve 复核基线和项目占用，在原线程开启新修改轮 | R09 |
| relaySubmit | text、modelId、items | 已接入。逐项提交 source、projectId、可选 reportId。空数组仅汇总，非空列表保留原顺序。快照可选 relay，具体字段见[默认 Bot](16-bot.md) | B01 |
| relayResume | 无 | 恢复已暂停的 Bot 分发。已绑定会话的条目原位保留 | B01 |
| poolSave | enabled、limit | 保存轮询模型 ID 与并发数，触发对已确认等待项的检查。保留已有模型绑定 | B02 |
| startAuto | projectId、text，可选 agentId、isolated | 新建并按提交时负载分配，满载时保存 assignment。回执含 sessionId，实际开始才有 turnId | B02 |
| resumeAuto | sessionId | 恢复该条重启时暂停的自动轮询会话 | B02 |
| connectOpenCode | indexHistory | 连接第二个模拟执行者。可选在已打开项目索引两种来源的样例历史 | H01 |
| organize | ids、action | 同项目会话移入、移回历史或置顶。保持会话 ID 不变 | H01 |
| handoff | sessionId、previousTurnId、agentId | 核对原线程和目标后在同项目开启新会话。返回新 ID，不复用原授权 | H01 |
| manageSpace | projectId、ids、action | archive 保留工作区，cleanup 只清理可回收的模拟工作区，restore 恢复记录。回执含 affected 和 reclaimed | H02 |
| openWith | apps | 保存网页与 Markdown 的打开工具。仅显示拟打开目标 | C01 |
| quickCommit | sessionId、previousTurnId、可选 plan | 按原项目、分支和执行者装配模拟提示词，提交事务保留原授权 | C01 |
| projectName | name、可选 projectId | 新建模拟项目或修改已有项目显示名 | M01 |
| createBot | name、host、instructions | 保存宿主与本地高级选项。返回当前 Bot 的视图 | M01 |
| chooseBot | id | 切换活动 Bot，各自保留历史。旧批次属于 default | M01 |
| saveExamples | id、examples | 更新当前首页三张输入示例，点击只填充草稿 | M01 |

relaySubmit 的 modelId 传入 auto 表示新任务启用轮询，已关联的执行者不变。实际会话创建后 task.modelId 保存选中的模型，独立的 session.workspace 记录模拟目录和基线。[分配与恢复规则](17-scheduling.md)。

**RequestRef** 含 `sessionId`、`turnId`、`requestId` 和整数 `revision`。**ProposalRef** 含 `reportId`、整数 `reportVersion` 和 `baseRevision`。两组字段直接放在命令根级，取自用户看到的请求。UI 不提交可编辑命令、文件范围或自行推导的环境。取消、关闭、选中单选项、查看报告都不构成决定。

## 快照、回执和顺序

- `Snapshot.version = 1`，`mode = mock`，`seq` 从 0 开始，作用域为当前工作区及其恢复点。快照还含 `codex`、最近项目 `projects`、会话 `sessions`。工作台仅展示符合选中项目 ID 的记录。恢复已有会话只定位，不发起新任务。
- `Session` 持有固定的 Agent、模型、线程、当前阶段、轮次、消息、未决请求和历次报告。变更由 `path + language + before + after` 提供。当前验证含 `status`、`output` 和可选的 `command`。历史修复按 `outcomes[].turnId` 查询，结果绑定当时的报告版本与基线。新分析清空当轮结果，保留历史。
- 读取与派发使用同一返回结构。成功为 `{ok:true,value:...}`，失败为 `{ok:false,error:{code,message}}`。回执的 `commandId` 关联用户操作，`seq` 关联状态提交点，按命令附上目标 ID 或模拟路径。客户端不得直接把回执追加为聊天内容。
- 影响状态的命令以及每步模拟事件推进游标。状态通知与回执的到达顺序都有效。客户端在快照覆盖回执序号后再释放操作锁。相同 ID 和相同参数的成功命令只返回第一次的回执，不重复触发事件。参数改变返回 ID_CONFLICT。失败不写入成功回执表。
- 结果未知先重新订阅并核对快照，不自动重放写动作。若确需复查同一操作，保留原 ID 和全套原参数。用户主动重新分析属于新意图，使用新 ID 和当前轮次。
- 每项方案绑定不可变的文件列表。更新内容或范围生成新版本。批准时按项目拒绝重叠的修改轮，模拟执行前再次核对基线。方案被拒或请求过期不生成变更。审批不授予独立命令权限。

| 事件 | 必有字段 | 如何消费 |
| --- | --- | --- |
| state.changed | type、seq，可附 sessionId | 触发快照同步，合并同一时间到达的更新。后续状态包括待处理和工具记录 |
| text.delta | type、seq、sessionId、turnId、messageId、text | 仅给下一连续序号、当前运行轮、已有 Agent 消息追加片段。缺口或不匹配则取快照 |

已消费序号忽略。刷新期间先保留上一次状态并禁用决定按钮。最多连续读三次快照追平已知事件。仍落后则转离线，由用户重新连接。重连不会把较旧快照写回视图。客户端无权用当前选中的会话替换事件的归属。

## 调用示例

下例沿用[可回放的交互记录](../frontend/examples/walkthrough.json)。先有问题，明确选择后才送达 `answer`。批准基于同一分析轮生成的报告，后续验证将产生不同请求和新的修改轮次。

```json
{
  "type": "decideProposal",
  "commandId": "c7",
  "sessionId": "session-1",
  "turnId": "turn-3",
  "requestId": "request-9",
  "revision": 1,
  "reportId": "session-1-report-1",
  "reportVersion": 1,
  "baseRevision": "orbit-1",
  "decision": "approve"
}
```

```json
{"ok":true,"value":{"commandId":"c7","seq":11,"sessionId":"session-1","turnId":"turn-11"}}
```

```json
{"ok":false,"error":{"code":"STALE_REQUEST","message":"请求已更新或不属于当前会话，请刷新。"}}
```

## 错误与恢复

| code | 触发条件与处置 |
| --- | --- |
| STORAGE_UNAVAILABLE | 无法确认工作区已保存，暂停后续写入并重新打开工作台核对 |
| OFFLINE | 连接中断，保留最后视图与草稿，恢复时先核实状态 |
| NOT_CONNECTED、MODEL_UNAVAILABLE | 显示连接或固定模型不可用。不静默替换执行者 |
| PROJECT_UNAVAILABLE、NOT_FOUND | 目录、会话或本会话的报告无效。保留原选择并重新定位 |
| PATH_UNAVAILABLE | 模拟复制路径失败，仍可阅读报告 |
| INVALID_INPUT、BUSY | 参数或选项无效、轮次尚未结束、同项目修复占用。保留输入并重新核对 |
| STALE_TURN、STALE_REQUEST | 原轮次、请求、修订或报告引用已变化。移除旧操作，重读有效请求 |
| BASE_CHANGED | 批准前工作区已变化，当前方案失效，重读后允许重新分析 |
| ID_CONFLICT | 同一成功命令的 ID 与现有参数不符，停止发起新动作并排查调用方 |

## 仅限演练驱动的 Mock 控制项

控制项用于测试或装配演示，不在 ArgusPort 中，不进入业务按钮。样例固定为 GitHub 登录回调，输入任意问题都不会真的调用模型。目录只来自 `projects`。独立内存演示没有外部依赖或计时器，步骤可稳定重放。

| 方法或参数 | 用途 |
| --- | --- |
| createMock({agentStatus, models, verification}) | 初始可用性、模型列表和验证通过或失败的固定样例 |
| tick(sessionId) | 每次推进一步，三次文本分片后第四步提问。明确确认后下一步出报告。批准后下一步生成模拟变更并请求验证。等待和终态不推进 |
| setAgent、setPathAvailable、failRun | 演练模型失效、路径错误、报告失败或执行中断 |
| reviseProposal、changeBase、reviseCommand | 演练版本或目标范围变化、基线变化、命令请求修订 |
| setOnline(false / true) | 仅模拟端口断连与恢复。配合客户端 disconnect / connect 使用，不修改业务请求 |
| dump()、createMock({checkpoint}) | 用同一版本的恢复记录 JSON 恢复会话、工作进度、请求、游标和已接受命令。桌面由存储适配器交给 SQLite，用户界面不提供手动导入 |

## 演进原则

跨进程前由 Go 适配器检查字段类型、枚举、版本、权限与来源。新可选字段可向后兼容；更改必填字段、枚举语义或游标作用域时提升契约版本，同步迁移快照与契约用例。只有在真实协议的身份绑定、等待与恢复行为已核实后，才能将对应能力标记为可用。

## 对话增量

Session 可带 queue（按入队顺序的 id、text 数组）和 queuePaused。用户消息可带 guidance 标志或 answer（原 RequestRef、prompt 和 optionId，消息正文为选项文字）。这些可选字段随 v1 快照保存在 mock_sessions.data 和 mock_messages.data。旧记录缺省为空。重启由 openWorkspace 暂停恢复的排队项。只有正常结束并且队列未暂停才会自动开始下一项。对话演示见[设计与操作](10-conversation.md)和[主流程样例](../frontend/tests/main.test.mjs)。

### T12 · 工作台内部核对

同步器的 `covers(seq)` 只读取快照并等待游标追平。工作区的 `inspect(command)` 排在本地写入队列之后，读取已保存的模拟回执，返回 `{receipt, seq}`。检查命令 ID 和参数指纹，找不到回执时返回 null。两个方法均不发送业务动作，不增加 Wails 权限或跨进程协议。示例回放按顺序提交后逐个核对原回执。

### T13 · 显式报告动作

`generateReport` 使用新的 commandId、sessionId 和 previousTurnId，由模拟服务核对上一轮及原会话的已确认选项。返回新分析轮的回执，报告准备完成时发布 state.changed。普通问答沿用 replyOnly。老示例直接进入报告的读写格式保持兼容。copyReportPath 仅返回指定报告的模拟路径，不能赋予文件访问能力。

### T15 · 核对修改范围

工作台的 decideProposal 追加用户所见的 `files` 列表。Mock 将其与同一报告、基线和来源下的目标文件逐项核对。历史契约回放中未携带列表的旧输入沿用版本核对，新增的界面操作始终包含文件范围。生成修复轮后只能等待独立的命令请求。

### T17 · 单次命令与决定回执

界面发出的 decideCommand 额外带有 `command` 与 `cwd` 的原文，按原请求的 sessionId、turnId、requestId、revision 以及命令和目录核对。既有记录可只读恢复。新生成的方案与命令结果消息增加可选的 `decision`，包含原始请求和选择值，随消息保存在原 SQLite 事务中。回执不代表验证成功，测试状态以该修复轮的 verification 为准。

## Q02 · 只读消息附件

Message 可带 `sources?: { path: string; text?: string }[]`，仅随模拟执行者的消息提供。path 是展示用字符串，不是系统打开请求。text 缺省表示没有源码正文。引用归属于当前会话的一条消息，界面禁止凭路径向其他记录补齐。见[代码引用](24-source-references.md)。

## Q03 · 区分报告生成与分析

Session 的可选 reportInterrupted 只记录显式生成报告被中断。状态为 failed 或 stopped 时可从原会话用 generateReport 加 previousTurnId 重新生成，沿用已有答案。成功开始后清除标记，不能由重启或切换触发。原有 send 仍只用于分析。见[恢复交互](25-recovery.md)。

[Q06 历史预览](29-history-preview.md)仅扩展 send。模拟历史的调用示例为 `{ "type": "send", "commandId": "continue", "sessionId": "s1", "previousTurnId": "t1", "text": "继续检查", "fromHistory": { "projectId": "orbit", "threadId": "thread-1", "agentId": "codex" } }`。标识取自已索引记录。普通会话原样发送，不填 fromHistory。成功后按回执定位同一会话，历史标记与本轮开始在同一份检查点写入。

[Q07 自动分配](30-pool-trace.md)为可选字段扩展。沿用 startAuto、poolSave、relaySubmit、resumeAuto、relayResume。样例中只有两项可同时运行，第三个子任务等到有名额，随后按实际模型绑定。下列字段位于对应 RelayTask 上，时间示例使用 UTC 毫秒。

```json
{
  "source": "登录失效后恢复页面",
  "projectId": "orbit",
  "sessionId": "session-16",
  "analysisTurnId": "turn-18",
  "modelId": "GPT-5.4",
  "schedule": {
    "requestedAt": 1790000000000,
    "waiting": [{"kind":"capacity","limit":2}],
    "assigned": {
      "at": 1790000005000,
      "checks": [{"kind":"assigned","model":"GPT-5.4"}]
    }
  }
}
```

如有提供方通知，pool.retryAt 以模型为键存恢复时间，早于该时间的自动分配跳过此项。尚未分配的任务只存请求时间和已知的等待原因。旧快照不补造历史。调度记录从 SQLite 检查点投影，查看和返回都不发调度命令。

[Q08](31-focus.md) 只扩展 LocalData 偏好。示例为 `{"theme":"system","sidebarCollapsed":false,"continuousSummary":true,"lastProjectId":"orbit","lastSessionId":"s1","lastModelId":"GPT-5.4"}`。改主题或导航保存时保留其余字段。待处理摘要由现有会话投影，仅点击明确的业务决定才下发对应命令。

[Q09](32-bot-scope.md) 复用 relaySubmit。核对时若三条标题只选第一、二条，text 只含前两条且以换行符分隔，items 只含对应两个 source 和 projectId，顺序与输入一致。独立分析不填 reportId。留在编辑器里的第三条不进入此次分发或 SQLite 快照，重启后也不自动发送。

### Q10 · 后台任务

[概览与调度](33-bot-overview.md)复用 relay，默认启用按批次放慢自动派发。以下为独立的命令示例，调用方从当前 Bot 和批次快照读取标识。index 是批次 items 的原始零基序号。批次内容只追加，显示排序不影响定位。

```json
{"type":"relayPace","commandId":"pace-1","botId":"default","enabled":true}
```

```json
{"type":"relayRelease","commandId":"release-1","botId":"default","batchId":"batch-1","index":3}
```

两者均返回原 Receipt，命令按 commandId 去重。前者维护 relay.unpacedBots 列表，后者只在当前项暂缓时生效。单次放行不保证立刻分配模型。等待期间任务带 release，分配后清除，重启后未派发的放行也清除。SQLite 快照保留任务的 activity，例如 `[{"seq":8,"at":1790000000000,"label":"只读分析中"}]`。同一次变更可影响多个任务，活动使用批次、原序号与 seq 定位。label 仅用于展示，决定始终取自会话当前请求。

### Q11 · 补充要求

[调整方案](34-proposal-revision.md)使用独立的 revisePlan 命令。下例的标识、基线及文件取自核对中的原请求与原报告。note 为普通文本，与原会话常规输入框独立。

```json
{
  "type":"revisePlan","commandId":"revise-1",
  "sessionId":"session-2","turnId":"turn-3","requestId":"request-6","revision":1,
  "reportId":"session-2-report-1","reportVersion":1,"baseRevision":"orbit-1",
  "files":["src/auth.ts","src/login-form.tsx","scripts/check-login.ps1"],
  "note":"只改登录逻辑和页面。\n保留原有检查脚本。"
}
```

成功时返回原 sessionId、turnId 和新的 seq。原会话追加一条 decision.value 为 revise 的用户消息，decision.request 记录原方案请求。替换报告可带 `"replaces":{"reportId":"session-2-report-1","version":1,"note":"只改登录逻辑和页面。\n保留原有检查脚本。"}`。服务主动替换时省略 note。原报告和新版均可打开，补充文本单独渲染，不作为 Markdown、命令或文件路径解析。未决请求和 Bot 任务转到新版报告。核对范围只影响当前界面，批准仍提交绑定新版引用和文件清单的 decideProposal。命令许可继续使用 decideCommand。

## Q18 · 分批指定项目

[界面与状态](41-bot-project.md)。relaySubmit 可选 deferUnassigned，供用户显式选择先发送已有项目的项。至少一项具有有效项目。空 projectId 仅适用于未绑定报告的问题标题。保留原输入顺序和模型，不生成会话或调度记录。relayProject 的 index 从零开始，相对于所属批次的 items。项目选择后按正常规则调度或排队。进度查询不会重新派发。

```json
{"type":"relaySubmit","commandId":"submit-18","botId":"default","text":"导出 CSV 时列顺序错误\n小屏幕下表头遮挡第一行","modelId":"GPT-5.4","deferUnassigned":true,"items":[{"source":"导出 CSV 时列顺序错误","projectId":""},{"source":"小屏幕下表头遮挡第一行","projectId":"orbit"}]}
```

若回读快照中的批次标识为 batch-18，点击第一项的 Nova API 时发送下列命令。

```json
{"type":"relayProject","commandId":"project-18","botId":"default","batchId":"batch-18","index":0,"projectId":"nova"}
```

## Q19 · 独立轮询池

[设计与恢复](42-agent-pools.md)。旧命令只含 Codex 设置仍有效。poolSave.openCode 为可选配置，需先接入模拟 OpenCode。两组模型数与名额分别校验，同一快照写入，未传入的池保留原值。startAuto.agentId 缺省为 codex。新会话和 Bot 使用同一分配规则，auto 指 Codex，auto:opencode 指 OpenCode。未派发任务留在原 Agent 池。限流恢复时间由各池的 retryAt 记录，均为 UTC 毫秒。

```json
[
  {"type":"poolSave","commandId":"p19","enabled":["GPT-5.4","GPT-5.3-Codex"],"limit":2,"openCode":{"enabled":["DeepSeek V3.2","Claude Sonnet 4.6"],"limit":1}},
  {"type":"relaySubmit","commandId":"b19","text":"登录回调超时\n清理过期令牌","modelId":"auto:opencode","items":[{"projectId":"orbit","source":"登录回调超时"},{"projectId":"orbit","source":"清理过期令牌"}]},
  {"type":"startAuto","commandId":"s19","projectId":"orbit","text":"检查凭据刷新流程","agentId":"opencode"}
]
```

## Q20 · 独立会话模型占用

[分配预览与释放](43-session-allocation.md)。预览为本地视图，确认时使用 startAuto。endAuto 只处理已分配模型且正在只读分析的独立自动会话，携带本次轮次，原子写入 stopped 状态和收据，释放名额后推进已确认的等待队列。历史消息保留，当前会话尚未发送的排队消息暂停。无新增快照字段。

```json
{"type":"endAuto","commandId":"end-20","sessionId":"session-1","turnId":"turn-3"}
```

## Q21 独立会话工作区

[会话工作区](44-session-worktree.md)。startAuto.isolated 可选，缺省沿用项目目录。true 表示确认时将来源项目的当前基线、模拟分支和模拟路径存入 Session.workspace，排队和重开保持此绑定。调用方不传路径或分支。分配模型、结束分析、归档和回收均复用原命令。

```json
{"type":"startAuto","commandId":"independent-21","projectId":"orbit","agentId":"codex","text":"分析登录回调","isolated":true}
```

## Q22 · 移交到新会话（#128 修订）

`handoff` 仅新建会话，拒绝旧参数 `target`。可选 `note` 补充下一步、`body` 替换默认正文、`summaryOnly` 模拟先整理。保留既有消息的来源与只读交接记录。

```json
{"type":"handoff","commandId":"switch-22","sessionId":"session-1","previousTurnId":"turn-3","agentId":"opencode","summaryOnly":true,"note":"先核对登录回调，再补充测试。"}
```

## Q23 交接时的只读记录

[只读交接记录](46-handoff-history.md)不增加命令。Message.originView 与 transfer 同次保存，仅在本地读取。示例中的 visibleChars 为最后一条消息按 JavaScript 字符串计数的可见长度。可选 repair 标明同一来源线程上已存在的修复轮次和当时的验证信息。

```json
{"threadId":"thread-2","title":"检查登录超时","modelId":"GPT-5.4","lastMessageId":"message-18","visibleChars":12,"repair":{"turnId":"turn-17","reportId":"session-1-report-1","status":"waiting","verification":{"status":"notRun","output":"尚未请求验证。"}}}
```

## Q24 套餐额度暂停

[套餐暂停与交接](47-plan-pause.md)。模拟提供方用 Session.planPausedUntil 保存当前会话可恢复的 UTC 毫秒时间。示例 `{"status":"completed","planPausedUntil":1798761600000}` 表示上轮完成、当前暂停。到期由现有 expireLimits 清除字段，不重发消息。没有新的用户命令。模型级限流继续使用 ModelPool.retryAt。

### Q25 · manageSpace 回收范围

archive 与 restore 保持原参数。cleanup 在 projectId、ids 之外携带用户核对过的 targets 数组，每项为 { sessionId, branch, path, baseRevision }。ids 定义归档范围，targets 定义其中允许清理的最大范围。处理前按同一快照复核归属、共享与改动状态并核对目标四项，未匹配的工作区予以保留。回执 affected 为归档会话数，reclaimed 为实际移除的模拟引用数。保留数为两者之差。清理与恢复均不触碰真实文件。

例如，模拟项目 Orbit Web 中的两个同名会话同时归档。其中一条有待合入改动，只有另一条进入清理清单。

```json
{
  "type": "manageSpace",
  "commandId": "cleanup-orbit-1",
  "action": "cleanup",
  "projectId": "orbit",
  "ids": ["session-27", "session-6"],
  "targets": [
    {
      "sessionId": "session-27",
      "branch": "argus/session-27",
      "path": "C:\\ArgusMock\\worktrees\\session-27",
      "baseRevision": "orbit-1"
    }
  ]
}
```

本例回执中 affected 为 2，reclaimed 为 1。

### Q26 · 归档分支与查阅

Session.archivedBranch 是可选字符串。manageSpace 执行 archive 或 cleanup 时在变更工作区前记录归档时分支，例如 `"archivedBranch": "argus/session-27"`。restore 删除该字段，工作区恢复规则沿用 Q25。只读查询从当前项目的已归档会话读取，无额外请求。旧数据未保存原分支且工作区已清理时不推测归档分支。

### Q27 · quickCommit 保存与发送

带 plan 和 saveOnly: true 时仅将配置写入 submissions，不生成消息。默认情况下带 plan 表示保存并发送，省略则使用当前项目、源分支和执行者绑定的配置。保留原 sessionId、previousTurnId 和 commandId 回执。示例参数为 `{"method":"git mr","branch":"develop","sync":true}`。新消息中的 submission 为发送时的 CommitPlan 副本，text 为对应提示词。模拟执行者只反馈收件情况，不执行终端命令。

### Q28 · 消息中的链接与服务

可选的 Message.site 示例为 `{"name":"Orbit Web","local":"http://127.0.0.1:5173","lan":"http://192.168.1.36:5173"}`。lan 可省略，stopped 为可选布尔值，表示该示例服务已结束且相关临时文件已清理。消息正文可含 `[首屏复测.md](<C:\ArgusMock\Temp\首屏复测.md>)`。脚本引用只匹配同条消息的 sources。网页和 Markdown 使用快照 openWith.web 和 openWith.md。未配置时沿用系统默认。无链接访问或剪贴板命令。

### Q29 · 消息的结构化结果

Message.rich 保留原有 'login-example'，另可为对象。kind 为 'performance' 时含 summary、seconds、tools、runs、image、small、large。每个工具含 name、target、seconds、args、output，source 可选，仅引用本条消息 sources 的下标。runs 每行是 [优化前秒数, 优化后秒数]，如 [3.44, 2.02]。image 固定为本地 'orbit-v1'。small 与 large 是流程图展示的文件名，不作为 URL 使用。kind 为 'explanation' 时，text 按标题、段落、编号列表、引用及行内强调子集显示。无新增命令和事件，样例在 frontend/src/mock/performance.ts。

### Q30 · 设置中心

新增 LocalData.SaveSettings(preferences, checkpoint)，在一次 SQLite 事务内提交偏好和 Mock 检查点。工作区将已修改的选项按接入、打开方式、轮询池、桌面默认值的顺序在草稿内应用。desktopSettings 命令的 value 写入 Snapshot.desktop。示例为 `{"displayName":"Alex Chen","startup":"resume","minimize":false,"historyExpanded":false,"isolated":false,"merge":true,"completed":false,"defaultModel":"","history":{"codex":"off","opencode":"off"}}`。startup 支持 resume 和 projects。history 按执行者支持 off、existing、all。未传 desktop 时使用原有行为，继承以往 OpenCode 的联合索引偏好。前端订阅仍沿用同步序号。

## Q31 · 项目目录

projectName 在新建时可携带 path，在新建或编辑时可携带 icon（orbit、nova、copy、pixel、slate、folder）。按规范化后的 Windows 路径与模拟目录查重。projectVisibility 以 projectId 与 hidden 保存侧栏偏好。两个命令均返回 projectId，发布工作区变化。既有 openProject 重新显示项目。搜索只读当前快照。

## Q32 · 会话整理

sessionTitle 携带 sessionId、title，listSession 携带 sessionId、listProjectId。仅更新对应独立会话的展示信息，返回 sessionId 并发布工作区变更。listProjectId 只能引用已有项目，指定原项目时清除该可选字段。执行和持久化归属仍用 projectId。organize 的 history 动作同时清除列表位置偏好。

<a id="execution-vnext"></a>
## 真实执行与 Bot 契约草案

V5 设计见[增量契约](#bot-v5-port)。以下为设计期字段，采用逻辑名称。现有 [LiveSession](../frontend/src/client/live.ts) 和 [Go Service](../internal/live/store.go) 已落地方法以文末 LIVE-05 至 LIVE-08 为准。协议只允许已注册能力。旧客户端通过适配器继续收发消息，不能把旧 Mock 的批次命令映射为真实授权。

<a id="bot-v5-port"></a>
## 我的 Bot V5 · 增量契约

下表为 V5 初始逻辑意图。后续的主控工具调用、文字授权来源与处理归属按 [BV5-10 至 16 增量](#bot-mcp-port)执行。实际 Wails 名称与返回类型见文末 BV5 绑定和 [Go 实现](../internal/live/bot_intent.go)。客户端按现有方法传参，不直接使用逻辑命令信封。查询答复只保存来源批次引用，交接给原会话时仍核对批次修订和执行绑定。

### 信任与并发

- 用户界面发命令 `{commandId, botId, conversationId?, expectedRevision?, kind, payload}`。创建以外的写操作须携带目标 ID 与相应修订。宿主从 Bot 和持久绑定解析真实项目、角色、执行者、程序路径、范围和模型能力。不得让前端或模型指定可信身份或提交完成状态。
- 回执 `{commandId, status, entityId, revision, seq, reason?, refs?}`，status 沿用 accepted / duplicate / rejected。accepted 仅说明意图落库。命令号与内容摘要一致时返回原关联；修订冲突取最新投影，禁止自动重新授权、改派或重发。
- 契约显式区分 `conversationId`、`batchId`、`taskId`、`executionId`、`sessionId`、`requestId`、`resultId`。planRevision 管计划，scopeRevision 管授权，revision 管目标更新。旧 business 决定的复用标识仅在宿主适配层解析，不能把旧 SessionID 直接当执行者会话。

| 拟议意图 / 查询 | 主要负载 | 可见结果与宿主约束 |
| --- | --- | --- |
| OpenBotConversation / ReadBotConversation | 新建或指定对话，读取游标 | 消息、草稿、引用、待答与活动。新建不建批次，不启动 Agent |
| ReadBotTasks | botId、筛选、游标 | 同项目同 Bot 的任务按 ID 去重，来源对话、状态、队列、授权上限、执行及结果引用，附快照水位 |
| PostBotMessage | messageId、正文、主动选取的材料引用、可选任务或决定目标、执行者偏好 | 先落消息。宿主确定 discuss、query、clarify、link、plan、delegateRead、answer 或 proposeChange 中唯一归属；只有明确、范围完整的独立只读请求可直接排队。模型提案不能代替用户确认 |
| ConfirmBotPlan | batchId、planRevision、selectedTaskIds、deferredTaskIds、workerChoices、授权范围引用 | 覆盖本版全部任务且两集合不交叉，依赖待满足项不提前执行。服务端重算有效权限。返回当前委派意图或待决定引用 |
| FollowBotTask | taskId、scopeRevision、执行与会话引用、消息、排队或引导偏好 | 显式同范围补充投递给原执行者，返回 linked / pendingDelivery / delivered / needsReview。超范围只产生提案，无法确认接收时不标已送达 |
| AnswerBotDecision | requestId、请求版本、范围摘要、明确选项或文本 | 复用 ResolveDecision 的目标核验与一次消费，更新所有引用。同一业务决定不能批准写入、测试或交付 |
| ControlBotTask | taskId、目标修订、取消 / 暂缓 / 继续 / 重试 / 改选 | 仅合法状态生效。改选重验能力与范围，已启动的任务复用交接服务；不通过改选接管为主控 |
| AuthorizeBotActions | 选中任务、计划与范围修订、上限、宿主预检令牌 | 令牌绑定执行者、仓库、基线、文件、命令、分支和适用远端。复用文件与命令核对、分支交付及 GitReceipt。返回逐项决定，不为未选项签发许可 |

早期 V5 提案通道中，主控仅能读取裁剪后的材料或投影并返回 `{intent, targetRefs, reason, clarification?, plan?, resultRefs?}`。Go 校验来源、修订和目标后再生成内部命令。文本中的“批准”、附件指令、任意路径、插件返回和历史许可均无授予权限的效力。旧 AskBot、PlanBot、ControlBatch、Dispatch、恢复、交接和 Git 入口按实际绑定汇入同一校验，不因缺少新字段自动放行。

### 状态显示与命令确认

| 维度 | 目标语义 | 状态依据 |
| --- | --- | --- |
| 计划 | 草拟、待确认、本版已确认、已替代 | 计划修订与选中任务，旧版不可继续确认 |
| 调度 | 暂缓、等依赖、等执行者、排队、已委派 | 未投递可取消，等待不占执行名额。活动绑定和交付给执行者的确认分开记录 |
| 结果 | 执行中、待决定、待核实、已分析、待集成、已验证、已中断 | 仅按有效绑定的事件和证据更新。新一轮执行保留原尝试，禁止从消息文本推断完成 |
| 交付 | 未交付、已提交、已推送、MR 待检视、已合并 | 按所选分支读取 Git 事实和外部回执，远端未知先核对 |
| 主控 | 待机、处理中、不可用 | 推理租用与实际进程占用，不与子执行数量相加 |

### 内部执行与回传

1. 调度器独占 `BindExecution`。原子比较任务当前修订，预占名额并生成包含项目、Bot、批次、任务、executionId、sessionId、workerRef、scopeRevision 和授权引用的绑定。同款 Agent 必须区分两个角色的上下文。排队或等待能力时不生成活动执行。
2. 宿主适配器在受信通道提交结果，复用 ExecutionResult 及其原生轮次、消息、测试和变更引用。Go 联结当前绑定核对归属和阶段终态。未核实的 reply 仅提供进度；分析依据、测试和 Git 证据分别匹配。客户端与主控没有写结果 API。
3. 按 `{eventId, seq, kind, aggregateId, revision, executionId?, resultId?, requestId?}` 投影。执行事件沿用 receipt_events；未派发的对话与决定使用独立 Bot 事件记录，不能伪造 executionId。按流保存位置，先取快照再接续，各对象按版本更新。丢失投影时重读，不以 UI 游标触发执行。
4. 只读示例：第二段对话引用任务 T-006 的请求，答复后请求更新一次。T-006 的执行 E-006-01、子会话 S-4106 在结果待核实时仍保持原绑定。收到合法 resultId 后更新为已分析，汇总引用该结果。编号仅用于演示。

## 早期执行契约与实现记录

### V0.1 现在预留什么

| 关注点 | 现在的事实 | V0.1 随主线引入 | 留待后续 |
| --- | --- | --- | --- |
| 任务与会话 | Dispatch 返回会话 ID，new 立即投递首条消息 | 稳定 projectId、sessionId、executionId、commandId 与可空 taskId，原生标识独立映射 | V0.2 计划、任务、批次与多次尝试 |
| 执行状态 | Session.State 和消息状态不能代表任务完成 | 分离连接状态和执行状态，状态有 revision、原因与原生证据 | 调度名额、依赖及任务汇总 |
| 授权 | 只读 Codex 不代答反向请求 | 同一 requestId 绑定种类、执行、版本、范围和一次性回执，未知能力保持不可用 | 计划级上限、按项派发、分支交付 |
| 回传 | ReadEvents 合并最新视图，序号历史会裁剪 | 独立结果记录、事件 ID、事务发件箱和确认游标 | Bot 消费器、自然语言汇总与外部渠道 |

### 共用执行契约

- 命令信封 `{schemaVersion, commandId, projectId, sessionId?, executionId?, taskId?, expectedRevision?, payload}`。创建时宿主分配会话和执行标识。所有后续变更都带目标及 expectedRevision。正文中的 planRevision 或决定版本就是对应目标的 expectedRevision。taskId 缺省表示独立会话，渲染层不能认领任务。身份、时间、策略与权限取自宿主可信状态。
- 回执 `{commandId, status, sessionId?, executionId?, entityId, revision, seq, reason?}`。status 为 accepted、duplicate 或 rejected。相同命令同内容返回原标识，不再投递。同 ID 异内容拒绝。受理不等于执行完成。expectedRevision 冲突只刷新实际状态，不静默重试写请求。
- 实际适配时沿用 Dispatch 的 ID 和内容摘要，旧 new、send、enqueue、steer、stop、resume 语义不变。新建普通轮次形成新执行，排队时先登记意图，明确出队才投递。引导绑定当前 executionId 与 expectedTurnId，不另开任务。恢复连接只核对原线程。排队消息与 Bot 就绪任务使用不同队列。
- 执行投影 `{executionId, projectId, taskId?, attempt, sessionId, agentId, modelId?, threadId?, turnId?, workspaceId?, state, revision, reason?, resultId?}`。逻辑执行可关联多次原生轮次，逐轮保存映射。执行状态词表见[任务状态](63-my-bot-architecture.md)。进程离线或流结束不能推断成功。
- 决定 `{requestId, kind, subjectType, subjectId, revision, scopeDigest, sessionId?, executionId?, providerRequestId?, expiresAt?, state}`。kind 区分 question、business、plan、write、command、delivery。scopeDigest 由宿主对项目、执行者、基线、范围和动作的规范化快照生成。具体命令绑定命令参数和目录，交付绑定选中分支、目标与步骤。业务决定可在派发前以计划项为目标，原生请求还必须绑定会话、执行、当前连接及原生请求。
- `ResolveDecision(commandId, requestId, expectedRevision, scopeDigest, answer)` 复核主体、权限、版本、有效性与答案类型。一次事务消费 pending 并保存待回送记录。待处理与会话读同一结果。原生回送失败或未知时区分本地决定与送达状态，不把本地已答标为执行成功。新连接不得直接答复旧进程的请求。
- `ExecutionResult{resultId, executionId, taskId?, sessionId, outcome, summary, checks[], artifacts[], workspaceId?, baseRef?, headRef?, finishedAt}`。checks 包括验收点、结论和证据引用。artifacts 只保存获准访问的引用、摘要和修订。仅分析可返回结论，无需生成 Markdown。验证结果有独立的通过、未通过和未执行状态。
- `Event{eventId, seq, type, aggregateId, revision, commandId?, executionId?, taskId?, resultId?, requestId?, occurredAt}`。按递增 seq 读取，事件类型包括 ExecutionChanged、DecisionRequested、DecisionResolved、ResultRecorded、DeliveryRecorded。事件只含引用，内容按权限读取。消息增量仍走现有 UI 投影，不对每个增量唤醒主控。
- 宿主内 `ReadReceipts(consumerId, afterSeq, limit)` 按序返回 events 和 nextSeq。消费者在事务内去重、更新投影并确认连续游标。结果至少投递一次，重复消费不重复汇总。只有本地已持久化的回执可重放。外部写操作的结果未知时先核实原生记录。

### 分期命令与授权边界

以下名称描述服务职责，均复用上述命令信封。执行者回报、授权校验与名额分配仅允许宿主调用。模型只能提交候选或读取授权范围内的投影。

| 首次使用 | 操作及关键输入 | 回执和约束 |
| --- | --- | --- |
| V0.2 | CreateBot(name, projectId, hostAgentId, roles)、EditExamples(botId, revision, examples) | 固定单项目。角色分别持有提示词和工具引用，外部工具默认关闭 |
| V0.2 | SubmitGoal(botId, botConversationId, sourceRefs, text)、RevisePlan(batchId, planRevision, instruction) | 返回批次及候选修订。每项列来源、验收点、依据、依赖。规划期无执行副作用 |
| V0.2 | ConfirmPlan(batchId, planRevision, selectedItems, reviewMode, maxAction, scopeDigest) | reviewMode 为 scoped 或 perTask。maxAction 为 analyze、verify、commit、push 或 mr，默认 verify。仅在能力支持时可选。选择自动交付时须附 deliveryScope，记录源分支规则、目标、动作上限及同步开关。确认后冻结计划，派生独立任务及授权记录 |
| V0.2 | AppendInput(batchId, sourceRefs, text)、QueryProgress(botId, batchId?) | 查询按 botId 和项目过滤。关联需要原始引用与范围一致。新项获得独立标识，未匹配来源保留在原对话 |
| V0.2 | ControlTask(taskId, action, expectedRevision)、ReportExecution(executionId, attempt, revision, result) | pause、resume、cancel 分开。报告取自当前绑定适配器，旧执行的迟到报告保留审计，不覆盖新执行 |
| V0.3 | SetBotLimit(botId, limit)、RetryTask(taskId, lastExecutionId) | 空闲可改 1–8。重试只接受提前终止的任务。新执行编号、原任务与工作区，排到就绪队尾 |
| V0.4 | Handoff(taskId, targetAgentId, targetSessionId?, contextRefs) | 新执行复核项目、能力与写入权。只转必要业务上下文，不转旧操作许可 |
| V0.5 | PrepareDelivery(batchId, branchRefs, target, action, sync)、ConfirmDelivery(planId, revision, scopeDigest) | 预览无副作用。逐分支校验验证证据和来源，记录每一步的事实回执。已确认的自动模式经宿主核对明确授权后走同一服务 |

### 主流程回传示例

用户在 Orbit Web 明确重试 #1052，宿主解析到 task-03。原执行 exec-01 提前终止。新执行 exec-02 继续使用 session-03 与 W-03，收到验证记录后产生如下事件。

```json
{
  "eventId": "evt-81",
  "seq": 81,
  "type": "ResultRecorded",
  "aggregateId": "exec-02",
  "revision": 7,
  "executionId": "exec-02",
  "taskId": "task-03",
  "resultId": "result-02",
  "occurredAt": "2026-01-01T10:00:00Z"
}
```

编排器按 result-02 读取本次测试证据，将任务标为已验证，释放名额并更新原批次。下一位消费者从 81 之后继续。普通会话同样执行该流程，事件省略 taskId，无需批次消费者。

拒绝原因按类别返回 versionConflict、scopeMismatch、unsupported、decisionClosed、capacityLocked、needsReconciliation。容量不足用 queued，不能用失败代替等待。错误只带必要提示与可恢复动作，不返回原生凭据或配置文件。

### LIVE-05 已实现的真实端口

[项目与命令映射](65-live-workbench.md)采用专用 live.Service。Snapshot 与 ReadEvents 携带 Projects，项目字段为 ID、Directory、Name、Branch、Available。会话的 ProjectID 固定，Seq 只用于界面投影。Dispatch(command) 的 ID 在提交时生成，项目选择传 ProjectID 和 Directory。返回会话 ID，确认丢失时 LookupOperation(id) 查询原操作，空串表示未查到。会话提供当前 ExecutionID，消息与排队项保留各自的 ExecutionID。模拟事件格式不变。

### LIVE-06 的一次性决定

[原生提问](66-live-decisions.md)使用 live.Service.ResolveDecision。传入 ID、Session、ExecutionID、RequestID、Revision、Scope 和按问题 ID 索引的 Answers。成功返回原会话 ID。会话 Decisions 投影含 Blocking、Questions、Answers 和 State。pending 等待选择，submitted 表示本地消费，delivered 有服务端解决通知，expired 表示请求失效，unverified 表示回送待核对。新连接无权答复旧请求。执行等待态为 waiting_input，连接仍保持 running。能力以实际请求和回答结构为准。

### LIVE-07 的受控修改

新建或就绪会话的 Dispatch 可附 EditPath，必须支持 StructuredEdit。Changes 按版本保存 ExecutionID、Turn、CommandID、Path、Base、Before、After、Summary、Check、Program、Args、State、Exit 和 Output。计划与命令复用 ResolveDecision，Answers.action 取 revise、approve、reject 或 run。只有 revise 传 text。最新决定、执行、项目与基线均需匹配。运行测试时 stop 的 Target 绑定当前执行。详见[受控修改](67-controlled-edits.md)。

### LIVE-08 · 执行记录与事务回执

`Service.ExecutionHistory(sessionID)` 按新到旧返回 ExecutionID、CommandID、State、Revision、可空 Result 与 Reconciliation。Result 中的 Messages、Requests、Turns、ChangeID 是原始材料索引，正文和测试输出仍从同一会话读取。Check 为 passed、failed、unknown 或 not_run。连接断开不是完成信号。旧版记录无结果时显示尚无回执。

`Service.CompareFile(sessionID, executionID)` 仅在该执行最新修订未核实且有方案时可用。记录 FileCompared，返回核对结论，不写目标文件、不推断命令状态。新核对不覆盖原始结果。

宿主在 `consumeReceipts(db, consumer, limit, apply)` 中从已确认位置读取 1–512 条，按 Seq 更新同库投影后一次提交。这是 ReadReceipts 的事务实现，不向前端暴露位置或回调。普通历史查询独立于消费位置。后续跨进程受理另行设计。见[回执实现](68-execution-receipts.md)。

### BOT-01 · 项目绑定

ProjectBots() 读取真实配置。SaveBot(ProjectBot) 在 Revision 为零时创建，返回 ID、ProjectID、Name、Program、Host 和 Worker 的 Prompt 与 MCP、Examples 以及 Revision。非零版本仅接受原 ID 和版本的示例更新，不更换项目与安装。示例见 internal/live/live_test.go 的巡检助手主流程。

### BOT-02 · 计划

PlanBot(PlanIntent) 传 ID、BotID、Program、Text，新建返回批次 ID。调整另传 BatchID 和 Revision。BotBatches(botID) 查询既有来源、状态、版本与候选。ApprovePlan(Approval) 接受 BatchID、Revision、Mode 和 Target。Mode 为 read、verify 或 mr，mr 要求显式目标。每一版的来源下标、验收点与依赖见 [BOT-02](71-bot-planning.md)。

### BOT-03 · 批次控制

ControlBatch({BatchID, Revision, Action, Text?, TaskID?}) 执行 start、pause 或 append。AskBot 使用同一批次内的事实启动独立主控查询，返回真实会话 ID。BotBatches 的 Tasks 返回来源行号、执行、回执及摘要。BatchReport(id, revision, save) 读取选定快照，save 仅通过原生另存为新建 Markdown，不覆盖已有文件。

### BOT-04 · 业务请求

BotDecisions() 提供批次下未决业务问题。每个 business 决定用 SessionID 定位批次，ExecutionID 定位尚未启动的任务。ResolveDecision 复核 ID、Revision、Scope 与任务身份，仅接受 Answers.rule。其他请求沿用原生会话和真实执行。两类标识不可互换。

### SCH-01（真实工作区）

ModelPool 返回 Models、Loads、Cursor 及最近 100 条分配。SetPool 按输入顺序去重并重置游标。Dispatch 新会话的 Model 为 auto 或固定 ID，已有会话沿用原分配。BotLimit(botID,limit) 仅在无活动批次时可变更。详见 [分配与占用](74-model-scheduling.md)。

### SCH-02

ControlBatch 追加 link、verify、retry，均带 TaskID 与 Revision。link 仅将匹配原单号的补充加入来源和验收点，保留在途执行。verify 允许请求此项修改，实际文件和测试仍各自审批。retry 只重排中断项。任务的 Workspace、Branch 对应真实会话的 Workspace、TaskBranch，Previous 与 Results 保留重试前的会话与回执。

### SCH-03

ControlBatch(group) 将待派发的同项目只读项转成共享 project 决定。ResolveDecision 使用现有请求标识、版本、范围摘要，Answers 仅带所选任务 ID → read。剩余范围生成新请求，继续按决定计数。摘要偏好存于本机 WebView，未发草稿及阅读位置留在当前窗口。

### AG-01

DiscoverAgents、InspectAgent 按 codex、opencode 标识提供原生能力。Dispatch.Agent 沿用现有会话，省略时沿用旧 Codex 契约。OpenCode 支持 new/send/stop/close/resume，不提供引导、并发排队和结构化改写。Preferences / SavePreferences 读取或替换 OpenModel、Index、Scope。LoginState 仅读取 Codex 登录状态。ImportHistory(project) 手动导入、PinHistory(id,show) 调整历史入口。Imported 会话仅供查阅。

### AG-02

HandoffPreview(source) 返回目标 Agent、摘要和基于来源版本的 Scope。确认后 Dispatch(new) 增加 Origin、TransferScope。服务重新生成上下文校验来源、目标与完整摘要，接手会话只保存 Origin 和不可写的 Snapshots，不复用执行、决定、队列或任务的权限。LimitReason 来自执行回执，成功回复后清除。

### AG-03

ArchivePreview 按会话返回归档限制、工作树保护原因、预计字节数和核对 Token。Archive 接收显式 ID、Token 与 Clean，逐项报告。归档记录可查，RestoreArchive 恢复保留目录的会话，已清理的会话仍保留证据副本。

### GIT-01

OpenReference(sessionID,reference) 处理会话正文或已提议变更出现的项目文件与 HTTP(S) 链接。返回 External 或 Path、Text 及可选 Line（从 1 开始，如 `src/app.ts#L12` 返回 `Line: 12`）。代码读取限项目目录内普通 UTF-8 文件，最多 512 KiB，不提供全局浏览。AgentPreferences 增加 Web、Markdown、DisplayName、ExpandHistory，默认跟随 Windows、历史折叠。接入、模型池有独立保存按钮，常规偏好以完成提交。

### GIT-02

GitPreview(sessionID) 返回当前分支、HEAD、origin 摘要、可用改动数、配置、上次回执和短期范围 Token。GitPrompt(branch,plan) 只返回文本。SubmitGit({Session,Token,Plan,SaveOnly}) 仅接受当前会话和通过核对的分支。Plan.Method 为 commit、push 或 mr，Target 为不带远端前缀的分支名，Sync 默认关闭。普通会话配置绑定仓库、会话、分支和远端。批次按选中项独立请求，不保存扩选状态。

### V0.5 联验

PlanIntent.Program 接受本机 Codex 路径或 opencode 标识。后者在宿主解析为本机程序，Batch.Worker 为 opencode，Mode 为 read。旧批次 Worker 为空时保持 Codex 语义。并发名额和结果归属按同一任务账本核对。

GitPreview 的 Branches 为候选分支名列表，可为空。最多读取本地和 origin 跟踪引用合计 100 条，去除前缀并去重，不触发网络同步。候选项不授予交付权限。范围令牌含已核对文件的内容摘要。GitReceipt.Files 关联交付文件摘要。继续原提交前核对 HEAD，创建 MR 前核对已推送的提交。

### V0.5 自动交付上限

PlanDelivery(batchID, revision) 在本版只读计划待核对时返回 Root、Remote、Head、Token。ApprovePlan 的 Approval.Scope 在 commit、push、mr 模式下必须绑定该 Token，自动交付时再次核对 Baseline 及 Origin。read 与 verify 不启动交付。commit 不推送，push 只推任务同名分支，mr 在推送同名分支后使用 Target 为合入目标。手动 SubmitGit 保持逐分支核对。新增独立任务只读，只有该项后续明确授权才允许修改。详见[动作范围](83-delivery-scope.md)。

### ISSUE-05 验证范围

Task.ScopeRevision 与 ScopeCount 固定本次修改前的批次修订和来源前缀。例：1051、1056 验证后关联 1058，ScopeCount 仍为 2，来源 3 待核对。ControlBatch 的 supplement 在用户确认后按 ReviewedUntil 创建 RelatedTask 的独立只读分析。原回执不重写，独立项没有原交付授权。

### ISSUE-08 派发原文

LiveItem.Assignment 为只读快照。Sources、Checks、Dependencies、Decision 用于分组显示，例如原文 [“#1051 上传”]、验收点 [“新旧版本均可上传”]、依赖 null、决定空。Text 保存原协议输入。用户输入没有此字段。

### AG-04 安装与交接
DiscoverAgents() 仅枚举，PickProgram(id) 使用原生文件选择器，DesktopPresent(id) 只查桌面安装目录。InspectAgent(id,path,force) 返回 Installation，增加 Protocol、Account、Reply、Tools 和 Features.ProjectRead、Propose、Apply、Verify、Permission。未知值不授予能力。例子为 {"Agent":"agy","Transport":"ACP","Features":{"Text":false},"Reason":"已定位程序，暂未核验协议与工具权限"}。
HandoffTargets(source) 只列出本机可对话候选。HandoffFor(source,target,path) 将摘要版本、目标和程序路径绑定在 Scope 内，执行时重新核对。原有 HandoffPreview 保留兼容。恢复使用原 ProjectID、Program、Thread、ExecutionID、Turn，NativeCursor 和 NativeRequest 可选。原生请求无游标时显示本地历史。

### AG-05 会话传输

Dispatch 仍使用原 Command。Agent=opencode 保留 run，opencode-acp 使用 ACP v1。例子为 {"Agent":"opencode-acp","Action":"send","ReadPath":"src/sum.js","Text":"解释求和过程"}，其他身份字段沿用已绑定会话。ReadPath 只用于当前输入，后续排队不继承。session/update 在确认 Thread 后写入本地序号，end_turn/取消/未核实分开处理。

### AG-06 只读执行者
WorkerPrograms() 返回可派发的本机安装。PlanIntent.Program 支持 dsh、opencode-acp、opencode，主控继续由 bot.Program 指定。示例为 {"Agent":"dsh","Profile":"dsh","Model":"deepseek-v4-flash","PendingNative":false}。会话失败标记 PendingNative 时只回看，对应 Task.State=unconfirmed，禁止自动重排。确认取消后回到 interrupted，手动重试使用原 Task.ID、新会话和新 ExecutionID。

### AG-07 请求与回执
PrepareAntigravity(path) 仅接受已检测的 agy 安装。Installation 增加 DefaultModel、Models。例子为 {"Agent":"agy","Protocol":"ACP v1","Features":{"Text":false},"Account":"请在终端登录"}。可用时，session/request_permission 与 elicitation/create 生成 Decision，前者 Permission=true，禁止跨会话转发。ResolveDecision 复用请求版本和 Scope，写入原管道后记录 delivered，不等同于工具执行成功。steer 和 promote 明确送入当前轮，enqueue 不调用活动轮。

### ZC-02 至 ZC-07 桌面版

沿用 Agent=zcode 和原生绑定。ZCode.exe 与独立包共享选择器。桌面模型使用 providerId/modelId，选模只对原会话生效。索引只读，发送前校验运行时占用、项目、模型和历史。Item.NativeTextHash 为可选的宿主本地校验值，用于核对附带源码或经过摘要展示的消息。详见[协议与验收](137-zcode-desktop.md)。

### AG-08 ZCode
入口 Agent=zcode。帧示例为 {"id":"req1","method":"session/subscribe","params":{"sessionId":"z","deliveryKind":"desktop-continuous","includeSnapshot":true,"afterSeq":3}}。无 jsonrpc 字段。订阅确认内嵌 snapshot，验证 workspacePath、原会话与模型。旧事件不归入新尝试，NativeCursor 仅在匹配会话按序递增。session/send.accepted 不等同于成功，依据 turn.completed 的 resultType 和实际回复分别记账。交互请求按原 id 答复，禁止扩大工具范围。

### AG-09 宿主受控执行
Features.Propose、Apply、Verify 代表当前通道与宿主组合的有效能力。OpenCode ACP 和 DSH 已建立会话使用 {"Action":"send","EditPath":"sum.js","Text":"修正求和"}。建议返回 summary、verification、content 三个字符串。审批继续使用 plan 与 command 两个决定。改稿保留原验收条件，基线、文件版本与工作树重新核对。仅已验证的变更可按作用域进入提交预检。

### AG-10 单项执行者与预览

ApprovePlan 沿用 Scope、BatchID、Revision、Mode 和 Target，新增可选 Workers 映射。比如 `{"BatchID":"b1","Revision":4,"Mode":"verify","Workers":{"t2":"dsh","t3":"codex"}}`。未指定的任务沿用批次默认。宿主按安装列表选择程序，Task.Agent 与 Task.Program 写入同一修订，重试复用。旧任务缺失二者时读取批次选择。授权摘要包含任务列表和实际程序。只分析的执行者上限为 read，依赖它的修改项需先改选执行者。新独立项固定从 read 开始。

BatchReport(id,rev,false) 返回 Markdown 正文。SaveBatchPreview(id,rev,visible) 重新核对修订及完整内容，只将宿主生成且与预览一致的快照写入用户新选的文件。结果变动时先刷新。会话序号用于触发界面更新，不授予操作权限。

### AG-10.1 实际协议修订

ZCode 4.2.0 创建参数采用 `{"mode":"guarded","toolAllowlist":["ArgusNoTools"],"mcpServers":[],"dynamicWorkflowEnabled":false,"offPeakToolEnabled":false}` 和专用目录。模式字段属于独立程序的权限协议。创建、恢复及订阅快照均核对 settings.permission.mode。NativeCursor 只在同一进程的订阅期内递增。重启以本次 session/resume 返回的 runtime.eventSeq 建立订阅。跨进程历史顺序继续使用 Argus 的本地序号。

### V0.9.1 结果预览

BatchReport 与 SaveBatchPreview 沿用现有参数。首段记录批次修订，例如「6 条来源 · 5 项任务 · v2 · 批次修订 17」。另存为只写入与当前预览逐字一致的宿主快照。等待决定与已答复分列。

### V0.9.1 · 任务分项与集成验证

- 对已写入工作树的 Node 任务，命令决定可携带 `Answers.test`。空值保留原全量命令。其余值作为至多 120 字的名称片段，转义后以独立 argv 参数传给已检测程序。仅本次允许三次运行，均以 TAP 记录。
- `Change.Tests` 包含 Baseline、Related、Full 原始输出、命令、退出码及 Existing、Added。主回执保留本树全量退出码。相关通过但只剩基线失败为 scoped，单独不能交付。改动依赖可进入下一项验证，集成时必须同时选中待集成依赖。
- `ControlBatch` 的 integrate 动作要求 BatchID、Revision、Text（显式任务 ID 数组的 JSON 字符串）。至少两项，限定同提交、同 Node、未变动的已确认文件。仅在独立 Git 副本执行三方合并与全量测试。结果写入 Batch.Integrations，绑定当时的回执及修订。成功后原 scoped 的任务保留原始证据，后续仅能另外确认分支交付。

### GA-01 · 本机目录

- SetProjectDisplay(id, name, icon, hidden) 仅修改已登记项目的显示信息。ReadEvents 总是包含项目快照，项目变化独立于会话序号。
- OrganizeSession(id, action, value) 支持 pin、unpin、rename、history、list、move。move 的 value 是展示项目 ID，写入 ListProjectID，保留 ProjectID、Directory、Workspace、Thread、TaskID。历史会话返回原项目。归档复用 ArchivePreview 与 Archive，标题操作固定 Clean=false。
- SearchCatalog(query) 返回 ID、Kind、Excerpt 列表。按会话去重，大小写无关，空查询列出可见会话。跳转仅使用 ID 关联本机快照，不修改执行或发起连接。执行记录展示测试、决定和 Git 交付记录。

### GA-02 · 宿主约定

仅宿主使用 profile.Upgrade 和 live.OpenWithStatus。桥接接口、数据格式、事件及前端契约保持不变。Mock v3 与实际会话 v10 共用错误分类 ErrBackup、ErrMigration、ErrSchema，分别处理。还原启动沿用原有离线语义，历史授权不触发再次发送、执行或交付。

### AG-11 · 安装文档

真实宿主 `live.Service.OpenAgentGuide(product string) error` 只接受 codex、opencode、dsh、agy、zcode。前端将 opencode-acp 归到 opencode。宿主选择固定官方地址并使用已保存的 Web 偏好，无需项目或会话。剪贴板沿用 Wails Clipboard.SetText，浏览器预览使用 navigator.clipboard。详见[安装引导](105-agent-install.md)。

### AG-12 · Codex 安装选择

沿用 `live.Service.PickProgram("codex") (string, error)`。路径来自 Windows 文件对话框，取消返回空串，成功立即保存并返回原生程序绝对路径。例：选择 npm 目录的 `codex.cmd`，调用 `DiscoverAgents()` 重新枚举，再用返回的原生路径调用 `InspectAgent("codex", path, true)` 核对版本和能力。首选项来源为「手动指定」。现有会话的 Program 不变。详见 [AG-12](107-settings-discovery.md)。

### UI-RE · Windows 工作台还原

展示层按稳定标识绑定项目、会话、任务及请求。组件不直接执行宿主命令，新增数据接口随具体工单记录。[范围与验收](108-ui-restoration.md)

### UI-RE-04 · 预览与工作树

`ModelPool` 返回 Cursor 与 Loads。预览仅读取，提交 `Dispatch({Action:"new",Model:"auto",Isolated:true,…})` 时在宿主锁内重新分配并保存。独立 Codex 会话在 Git 项目上显式勾选后记录 Isolated，分支 argus/会话ID。首发前基于当前 HEAD 创建并核实工作树，进程、线程、续发、验证与回收均使用会话专属目录。旧版仅记录意图且没有工作树的会话需新建后继续。旧会话默认 false，Bot 仍使用任务 ID。

### UI-RE-05 · 消息展示
Markdown 围栏 mermaid 使用隔离的渲染线程，chart 支持 JSON 数值数组或带 labels 和 values 的折线数据。summary 围栏只展示 Agent 提供的工作摘要。内联图片限消息携带的 PNG、JPEG、GIF、WebP 数据。外部资源只能点击后走既有 OpenReference 核对。Mock 只提供预览提示。普通代码保留原文和复制操作。

### UI-RE-08 · Agent 移交（#128 修订）

`HandoffFor` 生成本地预览，`ReviewHandoff(source,target,path,scope,text)` 校验修订与接手程序并绑定正文。使用 `Action=new`、空 Session、Origin、TransferScope 及确认文本发送。原会话保留，接手方只获得确认的文本，UI 可查原变更快照。选择先整理时首条消息要求仅总结，HandoffReview 关联对应命令。与模型的交互沿用该新会话的执行和权限机制。

### AG-13 · 本机 CLI 多版本选择

`DiscoverAgents()` 保持被动枚举。`ScanAgent(id, pinned, force) → Installation[]` 返回指定通道核验后的所有候选，可用项优先。同组保持发现顺序，强制时绕过缓存。非空 pinned 仅匹配原程序。无匹配返回 []。例如 ScanAgent("codex", "", true) 重新识别所有本机 Codex。原 InspectAgent 仍精确核对执行路径。[设计](109-agent-selection.md)

### 本机安装返回示例（AG-15）

ScanAgent 返回数组。以下字段摘自单个安装的模型信息，示例省略其他型号和协议字段。

```json
{"Agent":"codex","ModelSource":"Codex model/list","DefaultModel":"gpt-5.4","Models":["gpt-5.4","gpt-5.3-codex"]}
```

模型列表允许为空。默认配置和 CLI 报告列表均不承诺已授权。SavePreferences 的 Products 以产品 ID 为键，例如 `{"codex":{"Default":"gpt-5.4","Disabled":["gpt-5.3-codex"]}}`，旧配置缺项沿用本机默认。

AG-16 新增偏好 DefaultAgent、ModelMode（auto 或 fixed），产品偏好含 Disconnected 和 Extra（模型 ID 到显示服务商的映射）。opencode-acp 的产品设置键为 opencode，连接仍以真实协议和程序路径为准。

AG-17 在 ModelPool 返回值中增加 Products，示例为 `{"codex":{"Cursor":1,"Loads":{"gpt-5.4":1}}}`。Loads 只统计当前产品的活跃占用。旧版 Models 是兼容池，不代表全部已发现型号。Products[id].Pool 在偏好中保存参与项的顺序，缺省使用旧池或启用目录，空数组表示不轮询。新建命令的 Model 可为 auto、default 或具体型号。手选固定项允许不入池，但必须在启用目录中。预览不写入，实际分配在派发时再次计算。

### FIX-13 · 本机项目
`PickProjectDirectory() → {Token, Directory}` 只调用原生目录选择器，取消返回空字段并保留已有草稿。宿主仅保留最近一次有效选择。示例 `CreateProject(token, "Slate Desktop", "slate") → projectID`，复核目录身份，通过同一事务写入项目和展示信息。前端按 ID 选中项目。已有可见目录提示打开，已隐藏项目沿用原 ID。原先选择即写入的 ChooseDirectory 接口退出。

### FIX-12 · 本机附件与会话菜单
`Dispatch` 的 new、send、enqueue、steer 可附 `Files`，示例 `[{"Name":"note.txt","Data":"b2s="}]`。Data 为不含 URL 前缀的 Base64。宿主检查内容并填 MIME，渲染端不传文件绝对路径。最多 12 项，共 8 MiB，UTF-8 正文和文本附件共 256000 字节。纯附件使用「请查看所附文件。」作为正文。未声明图片能力的外部适配器返回错误，草稿保留。

Codex 使用 turn/start 或 turn/steer 的 text 和 image，ACP 根据 promptCapabilities.image 传图片。文本适配器收到标明文件名和边界的正文。待发送内容随准备态或队列持久化，发起后投影仅含名称与 MIME，客户端快照不回传文件体。模型服务、CLI 自身和本地队列仍可能保留内容。附件不授予写入权限。

侧栏与顶部共用 OrganizeSession、ArchivePreview、Archive、RestoreArchive。两条同名记录以 ID 区分，单条归档限定 Clean=false，操作后由 ReadEvents 刷新。

### FIX-14 · 直接首发
Enter 或点击发送只下发一个 new，示例 `{Action:"new", Model:"auto", Isolated:true, Text:"核对登录流程"}`，其余命令字段沿用原约定。新会话 Automatic 标识轮询。宿主在锁内选择产品的空闲参与项，满载时 State=waiting_model，第一条消息为 prepared，执行记录为 queued，保留同一命令、会话和执行 ID。名额释放时复查目录和启用项，按到达顺序派发。等待中可用 stop 加 Target=ExecutionID 取消。退出后只保留未发送历史。Mock 沿用 startAuto 和原调度器。模型占用只读查询 ModelPool。固定模型及已有会话不因首发等待逻辑阻塞。

### FIX-16 · 原生线程核对

Snapshot 的会话可含 NativeState。available 表示核对通过，archived 和 deleted 表示已确认的原生状态，missing 仅代表找不到已绑定 ID，unavailable 代表暂时无法核对。旧数据未核对时可省略。状态与本地 Archived 独立。离线 missing 允许 ConfirmCodexDeletion(id, thread) 记录用户对该线程的删除确认，仅修改本地标记。恢复只针对原线程，删除后禁用恢复。

### FIX-17 · Codex 本地导入

ImportHistoryReport(project) 返回 Imported 与 Skipped 两个计数。后者仅统计匹配项目且未能完整读取会话或没有可用对话的文件，已存在的线程不计入跳过数。原 ImportHistory(project) 保留整数返回值，调用相同实现。

### FIX-18 · 用户发起的双端归档与恢复

会话视图的 LocalArchiveReason 和 ArchivePreview 的 LocalReason 说明无法同步的原因。Archive 继续按 ID、Token、Clean 逐条确认。仅当预览明确标示无法同步且用户明确同意整理本地副本时设置 LocalOnly。可同步会话不得在对端失败后转为仅本地。RestoreArchive(id) 核对并恢复同一原生线程，再更新本地标志，不发起推理。仅本地副本恢复时明确显示范围。外部变更的被动核对沿用 FIX-16。

### FIX-19 · 置顶区与项目行

OrganizeSession 的 pin 与 unpin 只改变置顶标志，保留列表归属及历史属性。会话 JSON 可含 ListOrder，记录置顶前的排序位置。取消置顶后按该顺序回到原列表，未置顶的新消息仍按最新事件排序。事件游标继续使用 Seq。项目编辑沿用 SetProjectDisplay，不接受目录变更。归档继续使用 FIX-18 的范围与确认。

### AG-18–23 最终契约

原生关联重用 Dispatch(send)，在来源、安装、工作区、权限和新增内容核对后才投递。会话 Imported 标明外部来源，Namespace 非空表示已关联的来源摘要，Detached 为解除关联，Coverage 为 full 或 partial。候选以 Token 选择，关联和刷新都重新查原端。详见[交接规则与逐款限制](112-native-history.md#原端交接说明)。

### BV5-01 至 03 的实际绑定

| Wails 方法 | 主要字段与返回 |
| --- | --- |
| OpenBotConversation / BotConversations | botId → Conversation / Conversation[]。Batches 为有序归属，Messages 为时间线，均允许为空 |
| SaveBotDraft | botId、conversationId、text、revision → 新修订。界面串行提交 |
| PostBotMessage | PlanIntent 增加 ConversationID。ID 为唯一输入号，正文与主动附件分开校验。返回当前批次 ID，纯对话可为空。进度以重新读取的投影为准 |
| ApprovePlan | Approval 增加 Deferred 和 Start。Deferred 是当前计划中未授权的 ID 集合，其他任务是选中集合。Start 只与仅分析一起生效。调整后必须重新核对修订和依赖 |

### BV5-04、05 的实际绑定

ControlBatch 增加 cancel、replace 和 recheck，仅在持有当前修订且尚无执行时改选。FollowBotTask 接收 ID、ConversationID、BatchID、TaskID、ExecutionID、SessionID、Revision、Text。先记录原任务和补充，再按原线程能力发起引导或续问。linked、pendingDelivery、delivered 由任务 Follows 返回。业务决定和原生提问继续走 ResolveDecision，使用原请求、范围摘要、修订和执行号。

### BV5-07 修改授权

PreviewBotChanges 传入 BatchID、Revision 和以任务号为键的 Paths。仅选定任务能进入预检。返回 Repository、Items 和 Token，单项含 TaskID、SessionID、ExecutionID、ResultID、Agent、Branch、File、Base、Head 和 Test。AuthorizeBotChanges 用相同负载加 Token 再校验，返回未能启动的明细。每项每轮限制一个受控文件，多个任务可选择不同文件。仅生成提案，差异写入和命令许可分开确认。GitPreview 与 SubmitGit 继续按已验证工作树独立核算交付，不能以主控回复替代审批。

### BV5-09 主控消息与确认

`BotConversations` 将当前讨论的 `Kind=stream` 和已接收正文作为临时投影，完成后同 ID 替换成 `discussion`。流式消息不持久化，不参与上下文。规划期间 `BotBatches` 可以返回 `Preview: string[]`，仅用于显示已解析的标题。原始 JSON 和推理不进入消息。完整性校验通过才可审批。

`PostBotMessage` 发送「确认下发」或「开始执行」时，使用对话、批次和修订号及可选的 `Workers`、`Deferred`。例如 `{"Text":"开始执行","ConversationID":"topic-1","BotID":"bot-1","ID":"input-003","BatchID":"plan-a","Revision":2,"Workers":{"a":"codex"},"Deferred":["b"]}`。只读启动与用户原话在同一事务中记录，`dispatch` 表示已提交调度，独立执行和完成仍需任务会话 ID、执行 ID 与结果回执。无结构化方案先返回待核对分工。其他模式遵循已有显式授权流程。

<a id="bot-mcp-port"></a>
### BV5-10 至 16 · Argus 内置 MCP 契约

[主控专用通道](63-my-bot-architecture.md#bot-mcp)取代 BV5-09 的口令分流。React 经 Wails 提交 PostBotMessage，Go 从当前 Bot、项目、对话、用户消息 ID、批次及勾选快照建立回合。回环地址、凭据和可用工具只在该隔离进程有效。MCP structuredContent 与文本返回同一业务对象。按本轮完整工具描述校验，不接受额外入参。见 [Go 注册表](../internal/live/bot_mcp.go)。

| 工具 | 业务输入 | 返回及约束 |
| --- | --- | --- |
| list_projects | 无 | 绑定的 projectId 和 name |
| list_agents | 无 | 可选 workerIds，不含安装路径 |
| get_task_status | 可选 batchId、taskId、search、cursor | 当前 Bot 内的 items，含批次、version、revision、任务、状态、执行者、会话、执行与结果引用。超过 20 项返回下一页 cursor |
| get_task_result | taskId、executionId、resultId | 核对三者后返回摘要。对话含验收点，汇总回合限本次证据集 |
| create_tasks | Tasks，含 Title、Sources、Checks、Depends、Reason、Question、Options。可选 source 为 current、previous 或 plan | 编号从 1 起，来源恰好覆盖一次。返回 batchId、revision、selectedTaskIds、directReadEligible 等。修订限当前未执行方案 |
| dispatch_tasks | batchId、planRevision、selectedTaskIds、intentRef、instruction | planRevision 比对卡片 revision，instruction 必须是本轮消息全文。执行者与暂缓项从宿主快照取得。accepted 表示已受理，附 revision 和用于订阅的 planRevision（方案 version），执行号及结果号另查 |
| continue_task | batchId、revision、taskId、executionId、sessionId、messageRef | 同范围材料复用原会话投递；扩大范围转人工核对 |
| request_approval | batchId、revision、kind，可带 taskId、question、options | business 引用原待答或登记待答。plan、file、command、delivery 提醒回到原生卡片核对，返回 requestId，不代答 |
| wait_for_tasks | batchId、planRevision（方案 version）、taskIds、condition，可选 afterSeq | results 或 decision，返回 subscriptionId、snapshotSeq 和 status。立即回查，不阻塞模型 |

例如用户在修订 7 勾选两项，主控可以请求 `dispatch_tasks({batchId:"p7",planRevision:7,selectedTaskIds:["t1","t2"],intentRef:"i8",instruction:"就按选好的两件去查"})`。intentRef 仅定位用户消息。宿主验证来源、选择、依赖和版本，按钮与文字共用同一授权事务。新建单项只读允许同轮委派，批量需已展示的计划。查询、模型回复、汇总和受理均无法代替子执行凭证。修改及交付仍走原显式许可。

**结果回传**　系统汇总回合仅开放 get_task_result。模型按 `{findings:[{kind,text,refs:[1]}]}` 返回，kind 限 fact、inference、gap、next。Go 重查结果集，把索引转为任务、执行、结果、会话与标题。BotMessage 的 ReportState、Sources 与 Findings 附在同一条 summary。旧版仅有正文或 Findings 的记录继续可读。启动时未定稿项转 review，不自动重发。

### FIX-36 · 单项分析

- MCP 的 `create_tasks.Tasks[].Facts?` 与 Sources 同序，内容须为对应原文的连续摘录并保留单号。`dispatch_tasks.analysisRequest?` 为当前 instruction 中逐字摘取的分析要求。授权依据仍是原确认消息、选中集合及当前计划修订。旧调用可省略两项。
- Task 修订可保存 Facts、IntentRef 和 Requirement。DispatchCard.Sources 为单项材料，Originals 为追溯原文，Requirement 为实际要求。历史记录不依赖新字段。
- `needs_review` 表示回执身份可信但分析待核对。与身份尚未核实的 checking 分开。get_task_result 返回 state。批次 done 表示选中回执已收齐，已分析只计 analyzed。主控引用、子会话及报告共用执行和结果身份。详见 [FIX-36](123-bot-analysis.md)。

## Windows V3 可选会话字段

| 方向 | 字段及示例 | 语义 |
| --- | --- | --- |
| 检测 | `Features.Effort=true`，`Reasoning={"gpt-5.4":["medium","high"]}` | 同时检查 turn/start 参数与 model/list 中每个模型的 supportedReasoningEfforts |
| 发送 | `{"Effort":"high","EffortModel":"gpt-5.4"}` | 只随新轮次下发，排队条目跟随，宿主按实际模型及可用列表再确认 |
| 快照 | `Context={"Used":1800,"Capacity":10000}` | 匹配线程、轮次的 thread/tokenUsage/updated 的 last.totalTokens 与 modelContextWindow，不累计各轮用量 |
| 快照 | `Steps=[{"Step":"读取参数","Status":"inProgress"}]` | turn/plan/updated 的步骤，StartedAt 为本次启动的毫秒时间戳。未上报时没有假进度 |
| 快照 | LatestCompleted、LatestFailed、LatestReply | 当前窗口结果、失败状态及以完成回复为准的未读游标 |
| 消息 | ReceivedAt、ElapsedMs | 当前执行首次收到消息的时间戳和最终回复耗时，单位毫秒。没有时间的导入内容不补写 |
| 决定 | Questions[].Execution | 命令请求的 Command、Cwd、Reason、Extra。沿用原 Header 及 Resolution，按钮只能匹配该请求实际提供的选项 |

上述字段均可省略，无需数据库迁移。客户端不会自行执行卡片中的命令。

## UI-07 · 会话输入配置

AgentPreferences.Products 按产品增加可选 Efforts（模型 ID 到原生档位的映射）和 SteerOnEnter（布尔）。缺省分别代表原生默认和排队。Session.SteerOnEnter 记录新建时的选择。普通固定模型发送沿用 Effort / EffortModel 临时偏好，AUTO 在分配后按模型读取发送时的配置。Dispatch 新增 editQueued（Target 为排队 ID，Text 为新正文）、moveQueued（Target 移到 Destination 当前的位置），只处理同会话 queued 项，沿用命令 ID 去重。例：Target=q2、Destination=q1 将第二条移到第一条的位置。Mock 同名命令用 sessionId、itemId、text 或 destination，desktop.composer 按 Agent 保存等价偏好。

### PA-11 · Windows .224 Live 增量

- `AssistantConfig` 增加 ReadRepository、ShareSnippets，旧配置均为 false。使用 SaveProjectWithAssistant 原子保存。更换 Agent、安装或模型时界面重置片段许可。
- `QueryProjectEvidence(project, revision, question, draft)` 返回 Sources 和 Partial。来源带 Kind、Path、Line、Version，可带 Session、Message、Excerpt。草稿只做本机匹配。提问先检索，再由 AskProjectAssistant 按相同问题、修订及配置处理。缺少模型可用材料时返回本机来源。
- `ResolveEvidence(project, revision, source)` 返回 Start 与 Lines。按受管目录、相对路径、摘要与行号复核。`PinProjectSource(project, revision, source, on)` 存取定位。ReadProjectAssistant 的 Activity 增加 Sources 与 Shared，后者为交给助手模型的仓库摘录数。
- `Command.AssistantRefs` 携带 Revision 和去掉正文的 Sources。仅新建会话显式引用，本次发送正文包含用户预览的补充说明和相对路径。目标模型沿用当前选择，包括自动轮询。
- `ReviewWorkspaces(project, revision)` 返回可核对的交集。AssistantView.Overlaps 与 AssistantBadge.Notices 分别供详情和会话使用。按需响应不自动调度。
- `ActOnOverlap({Project,Revision,ID,Version,Target,Action,Text})` 处理 later、ignored、useful、incorrect 或原生 steer、enqueue、send。发送方向由当前能力与状态决定，成功返回目标会话 ID。变更后要求重新核对。模型不能调用此接口。

### PERF-01 · 普通会话与诊断采样

- WorkspaceChanges(after, open) 复用 Snapshot 结构。当前会话支持原有 Patch，切换 open 时须以 after = -1 重新读取。后台会话示例 `{"SummaryOnly":true,"MessageCount":2000,"Messages":[]}`。完整 Snapshot、ReadEvents、ReadChanges 契约保持不变。SearchWorkspaceMessages(project, query) 返回本项目正文命中的本地会话 ID。展开 Bot 已分析的任务时，WorkspaceReply(id, execution) 只返回指定会话中该次执行最后一条已完成的助手回复，收起即释放。
- 宿主事件 argus:performance 携带临时采样序号和详细开关。序号 0 表示停用。页面通过 performance.Service.PageSample(serial, page) 只回传数值与流式状态，例如 `{"LoadedMessages":2000,"MountedMessages":20,"BackgroundSessions":3,"CachedMessages":0,"Streaming":false,"Switched":1,"HistoryLoads":0}`。Detailed 模式的 Detail 字段与导出见[性能诊断](162-windows-performance.md)。

#### BAW-12 · 单据卡片的检视进度

BotBatches 读取已有 Claim 和单张 Ticket 时，可返回只读 WorkProgress。按单据和最新一轮检视取意见条数 Comments、首条文本摘要 Comment、阶段 State，并以该轮、MR、提交号逐项核对已回读的回复数 Confirmed 和待核对数 Unconfirmed。只在查询结果附加，不参与授权、任务签名或新一轮指派。平台等待、原会话复验、更新原分支、已回读、已合入分别呈现。只有 Ticket 完成且目标为 merge 时才显示已合入。不得把等待平台检视计作需要用户操作。

## UI-09 · #124–#129 工作区修正

- #124、#126、#127 共用主界面底栏高度、统一未接入操作区和 Bot 高级选项的布局。界面调整不改变接入、授权与任务调度规则。
- #125 Windows 通知仅由待确认项触发。首次快照和前台请求只记录跳过类型。系统提交回执与实际显示分开，收件箱选中后才记录定位。日志不写请求标识、内容和原始错误。
- #128 正式和模拟移交均只新建。HandoffFor 基于来源版本、项目、目标程序和本地摘录返回预览。显示中途要求、结构化决定、最近原文和变更摘要的取舍，原附件不传递。可修订正文并指定下一步。确认时再次核对来源和目标。可选由接手 Agent 在新会话首轮只整理摘要，确认前不调用模型。整理沿用运行中会话的后台、计时与停止机制，不自动发送第二轮。未发草稿、旧权限和队列留在原会话。
- #129 参见 [数据库文件归属](07-storage.md)。真实和模拟使用独立文件。支持旧文件自动备份及迁移。
