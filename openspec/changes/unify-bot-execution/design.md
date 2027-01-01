## Context

以 [Windows .245 交付记录](../../../docs/163-baw-implementation.md) 和 967180f 的代码为准。UCD 1.3 是交互目标。企业 Agent、Atlas 和模拟结果仅是原型数据。以当前可用安装、原生声明和实际权限判断支持范围。

## Goals / Non-Goals

统一按需和主动派发的执行配置，让用户在原对话换模型、为单次新任务指定执行者、在原任务上移交。保留一个 Go 调度器、一份 SQLite 任务事实和一条结果链。主控身份、普通会话跨 Agent 交接及项目助手范围不变。无主控交接弹窗或重授权流程。

## Decisions

### 1. 代码复用与重构清单

以下前端路径相对 `frontend/src`，服务路径相对 `internal/live`。下表记录开发前的处置方案。实际落点见[实施记录](../../../docs/164-bex-implementation.md)。

| 工单 | 现状及复用依据 | 需改造或退出的路径 |
| --- | --- | --- |
| BEX-01 | `bots.go` 的 ProjectBot、saveBot，`programs.go` 的 WorkerPrograms，`registry.go` 能力表，`bot_models.go` 的 BotModelChoices | 现有更新只带示例或单独保存模型。新增配置读写和安装解析，固定已建 Bot 的 HostAgent、Program。子任务通道、安装、策略和配置修订显式落地 |
| BEX-02 | `ui/ProjectBots.tsx`、`BotModels.tsx`、`BotTile.tsx`、`BotWork.tsx`、`Dropdown.tsx`、`mock/botV5.ts` | 创建、更多菜单及并发快捷入口共用编辑状态与保存。移除输入区 AgentChoice、workers[key] 及首个程序兜底。保留 BotPlan 的任务级选择与附件 |
| BEX-03 | `bot_intent.go` 的 PostBotMessage 依据 bot.hostID 和 Program 发起主控调用，`bot_models.go` 的 allocateNew 区分主控与子任务 | Bot 级快捷模型选择复用同一写入，后续讨论、检查和汇总按主控快照启动。不能调用 `session_model.go` 的 SetSessionModel 改写 Planner 或已绑定任务 |
| BEX-04 | `plan.go` 的 preparePlan、executor、approvePlan，`tasks.go` 的 nextLocked、dispatchReady，`allocation.go` 和 `bot_counts.go` 的限额、负载、游标 | 任务授权时冻结执行策略，实际分配时按实时负载取模型。移除 allocateNew 对已批准排队任务重读可变池的依赖。消息、计划和直接派发用同一解析 |
| BEX-05 | `work_scope.go`、`work_check.go`、`work_claim.go`、`proactive.go` 的范围预览、检查、认领和归属 | PreviewBotWork 目前将 Worker、Program 设成主控。改为解析子任务安装，workRecipient 纳入有效策略。预览、配置和授权合并提交。UpdateBotWork 当前重读旧 Bot，不能直接串联 SaveBotModels 和 UpdateBotWork |
| BEX-06 | `bot_plan_mcp.go` 的 intentRef、计划来源，`bot_dispatch_mcp.go` 的 dispatchRead 和 approvePlan，`ui/BotPlan.tsx` | 主控只提议目标别名与任务引用。宿主从本轮原话和已选任务构造待确认对象，确认前拦住同轮直派。现有直派会清空 Workers，不能仅在前端塞入覆盖值 |
| BEX-07 | `tasks.go`、`engine.go`、`protocol.go` 和各原生通道的中断、回执，`ui/BotBatch.tsx`、`BotJournal.tsx` | ControlBatch.pause 暂停整批，taskChoice 处理未绑定会话的改派，StopBotTurn 只停主控。新增任务级停止意图、停稳核验及可恢复预览 |
| BEX-08 | `mandate.go`、`delegation.go`、`task_tree.go`、`assignments.go`、`tickets.go` 的任务许可、Attempt、树租约、写者约束和 Ticket | 只复用 `handoff.go` 的摘要思路。`LiveWheel.tsx` 的 new/send 面向普通会话，不能接管 Task。接手须重签单项许可、创建新绑定、保护未提交改动 |
| BEX-09 | `bot_wake.go`、`bot_summary.go`、`continuation.go`、`work_review.go`、`work_delivery.go`、`bot_groups.go` | 按当前有效尝试更新证据、后续检视和摘要引用。旧尝试只读追溯。同一任务投影给主对话、待处理、工作台和项目任务 |
| BEX-10 | `ui/BotPort.ts`、`client/projectBots.ts`、现有 Mock / Live、截图和验证分层 | 对照修订后的 UCD 范围，分别记录 Windows 观感、真实通道、回环和企业待验，不把模拟确认当作已执行 |

### 2. 能力按源、目标和任务求交

`registry.go` 的静态标记只用于初筛，不能证明已经支持热移交。源要能按执行轮停止并核实终态，目标要能创建独立线程、绑定指定模型、在同一上下文执行并返回可核验结果。原端续聊能力仅用于恢复原执行者。移交使用新线程。

| 通道 | .245 子任务声明 | 接手候选范围 |
| --- | --- | --- |
| Codex | worker、changes | 分析及受控修改。核对当前安装和回执能力 |
| OpenCode run / ACP | run 仅 worker，ACP 另有 changes | run 仅分析，修改须明确绑定合格 ACP 安装，不能因共用产品池替换传输 |
| DSH | worker、changes | 按 ACP 实际工具、目录和模型能力放行 |
| Antigravity | worker | 仅分析，核对可读上下文及可验证停止 |
| ZCode | worker、contractChanges | 按契约工具与原生会话能力判断，不把契约修改等同任意工程写入 |

任一能力不足，入口说明具体缺口，原任务仍可追踪。企业扩展沿用既有注册点。原型中的虚构安装不得写进产品候选。Git、MR 和业务写入独立验权。

### 3. 技术决策及权衡

- **配置与实际执行分离。** 宿主持有安装绑定，前端仅提交选择引用。任务拿不可变分配策略，启动时才取实际模型。既能反映最新负载，也保留已经批准的数据接收方。详见[配置决策](../../../docs/63-my-bot-architecture.md#bex)。
- **预览再提交。** 按需模型可直接保存。主动工作使用拟议配置预览完整范围，确认后原子提交，取消保留旧配置。指纹变化的老认领不能凭新设置自动扩大权限。
- **一项移交一条记录。** 等待确认释放计算名额，保留工作树所有权。接手和恢复都经原队列，繁忙时显示等待。使用原任务和新尝试，避免新建批次或把旧原生线程 ID 交给其他产品。见[契约](../../../docs/05-contract.md#bex)和[存储](../../../docs/07-storage.md#bex)。

### 4. 单项移交状态和调度

移交状态单独记录，和任务原有业务状态一起投影。新旧执行都要经过同一任务级排他检查。下面是拟议存储状态，不能直接复用整批 paused。

| 移交阶段 | 调度与权限 | 下一步 |
| --- | --- | --- |
| stopping | 原尝试仍计入并发，停止新工具请求。按源执行标识停止，等终态与外部回执 | 停稳进入 review。原任务先完成则结算并关闭意图 |
| review | 释放计算位，保留原任务和树的所有权。其他项可补位 | 用户选择接手或恢复，关闭详情仍留在待处理 |
| queued | 记录唯一决定与目标，禁止旧尝试自动续办 | 按现有负载与并发上限取得名额 |
| binding | 同一任务最多一条启动意图，计入在途名额。按实际安装重新核对模型和工作区 | 绑定回执确认后切到 transferred 或 restored，不以点击成功为接手成功 |
| transferred / restored | 移交已结束，继续按任务状态计数。旧尝试只保留证据 | 执行、验证和结果回传沿用原体系 |
| reconcile | 结果不明时冻结新分配，未证实停止的执行仍占位 | 只读核查实际状态，待宿主证据或用户决定，不能自动重发 |

统一检查点包括 tasks.go 的 nextLocked、bot_counts.go 的 takesSlot 共享占位逻辑、nextCorrection、nextExplanation、用户追加和所有外部写入入口。占位按任务与执行尝试去重。finishTask 识别显式停止，等待移交时不产生完成唤醒。旧线程不能绕过授权从普通会话恢复写入。复用原生收纳规则，接手产生的历史轮次不单列为业务任务。

### 5. .246 实现映射

- 以 Task.Handoff 随 bot_batches 和 bot_revisions 保存，复用原授权与尝试历史，不新增第二份状态表。stopping 表示停止请求，review 表示收到对应终态，queued 和 restoring 共用原调度器，transferred 与 restored 在实际绑定后落库。无法证实停止时不创建接手线程。恢复保留会话和主控，移交仅更换子任务执行绑定。
- 用户明确点名单个新分析任务时，create_tasks 可携带 workerRequest。确认卡由原计划和消息生成。移交、单次指定在待处理中通过原任务入口确认。追问或检视续办在执行期间不另行移交。
- 详细方法名与 DTO 见[契约](../../../docs/05-contract.md#bex)。模型和程序按本机目录核对，动态默认值在分配时取实际值。原型中的虚构 Agent 不进入产品能力注册。

## Risks / Trade-offs

- 主控接收用户原话时已经能读到其中的信息。一次性确认约束的是发给子任务的新增内容。预览列明接手人能读的目录与材料，不声称只发送摘要就没有仓库访问。
- 中断返回和进程静止存在时间差。停止请求成功、超时或 UI 消失都不算停稳。原执行先完成则走真实结算，未明则只允许核对。宿主工具、测试与外部写入有在途动作时先读回。
- 等待期间同批其他任务会修改批次修订。宿主重读后按目标任务、授权、尝试及摘要校验，使用最新修订条件写入，保留兄弟任务结果。目标内容变化需重新预览，不能提交陈旧整批副本。

## Migration Plan

不要求 .245 跨版本迁移，按全新工作区和同版恢复设计。分阶段开放功能，BEX-05 前不宣传主动和手动共用策略。BEX-07 只完成内部准备链路，BEX-08 完成确认、恢复和重绑后再对已验证通道开放。自动认领任务等到 BEX-09 验证续办与外部回读再开放移交。
