# 我的 Bot · 自主工作 V1 设计基线与源码核对

> Windows 0.6.0.245 已集成 UCD 1.1。早期方案与 BEP 源码核对保留供追溯。当前接口、实现差异和未验项目见[交付记录](163-baw-implementation.md)。

### UCD 1.1 · 实施与验收索引

以 39 屏 UCD 1.1 取代 V1 原 15 屏编号。下文旧图号仅供追溯。01–08 按需批量与并发补位，09–15 详情、历史和主控，16–19 普通会话与项目助手，20–26 新建、服务与工作范围，27–34 存量、增量、交付、检视与记录，35–38 决定与管理，39 卡片删除。1380 × 900、100% 下比对明暗主题，原型导航条不计入窗口。

按需批量为默认路径，示例只填草稿。两种 Bot 均可接收新指令。用户消息持有原话依据，定时检查持有检查轮与证据，两条路径共享任务队列，不共享扩大授权。四单并发三仅为验收样例。从 PERF-01 .244 接续，保留按需读取任务回复。

[需求](01-requirements.md#baw) · [架构](63-my-bot-architecture.md#baw) · [排期](02-roadmap.md#baw) · [技术设计](../openspec/changes/bot-proactive-work/design.md) · [验收](../openspec/changes/bot-proactive-work/specs/bot-proactive-work/spec.md)

## 范围与优先级

核对点为 [main 8e8a293](https://github.com/tppioneer/Argus/tree/8e8a293e228fc1a81020562527bb4f033a2c0b5a) Windows 0.6.0.243。BAW 是待开发工单。下文前两列为源码事实，后两列为目标。保留 [BEP 实施记录](161-bep-implementation.md) 和 [联合验收](../openspec/changes/bot-event-continuity/verification.md)，不把前序实验计作新能力已通过。

用户已认可「我的 Bot · 自主工作 V1」。该版覆盖新建、主动工作、运行管理、例外决定和跟进流程。[V1 交互补充](04-frontend.md#baw)优先于原图的输入区、详情菜单、空态、收纳与服务入口。原图未重绘，其他页面沿用已交付客户端。设计文件在产品仓库外单独交接，不纳入构建。校验用 SHA-256 如下。

| 原型交付件 | 指纹 |
| --- | --- |
| Argus-Bot.html | `3224e0085953ddd5197033961395d97ec7d9e42d03e432d130eba3e26fe37984` |
| Argus-Bot.pdf | `fd35a01dae5427ff69f7cf54f9bd905541e8aaa2ec69f3e21d5dcb93207d1d07` |

## 从配置到交付

默认模板为「自动处理新指派给我的 DTS 问题单，修复并验证后提交 MR，跟进检视意见直到合入。遇到需要我决定的问题再问我。」可改为仅分析、仅检视或项目内其他目标。用户指令决定目标，已确认范围决定上限。模板、工具名、单号和平台字段均不得硬编码成调度条件。

| 截图号 | 用户看到的行为 | 工单 |
| --- | --- | --- |
| 01–03 | 我的 Bot 首页同时显示按需与主动 Bot。新建时带入当前项目和基线分支，主控和模型可改。只选已有的一项 MCP，展示服务来源和能力概述。高级项收起子 Agent、并发与 Worktree | 02–03 |
| 04 | 核对服务账号、接收模型、项目、分支、允许的动作及保留决定。可返回修改，一次启用。工具明细可展开，不强制逐项填写 | 03 |
| 05–06、06b | 首次记住 25761001、25761002、25761003。下一次列表多出 25761008，按任务记忆接单。点击「为什么判定为新单？」查看来源和前后差异 | 04–06 |
| 07–08 | 子 Agent 隔离修复并验证 100 行只导出 99 行的问题。推送修复分支，创建 !128。卡片自动转为等待检视 | 07–08 |
| 09、09-dark、10 | 核对检视意见，恢复原来的子会话与工作树。独立副本修正复验后更新原分支，回复并回读，显示等待复核 | 09–10 |
| 11–12 | 代码平台确认合入，卡片保留一次接单、两次提交与一条检视的时间线。DTS 状态未变，Bot 继续检查下一单 | 08、10–11 |
| 13–14 | 明文手机号与脱敏规范冲突时，原卡和待处理展示同一问题，无预选。选择保留脱敏、暂缓或自由回复，仅恢复对应工作 | 11 |
| 15 | 点击「主动工作中」查看指令、服务、记忆、上次和下次检查，可暂停、恢复、立即检查、编辑或撤销 | 03–05、11 |

以上编号指原始截图名，非 PDF 页码。示例时刻、账号、SHA 与服务名只用于验收。原型底部演示导航不进客户端。

## V1 交互补充的实现核对点

| 工单 | .243 现状 | 本次变更及验收参照 |
| --- | --- | --- |
| BAW-02 | ToolCenter 的 MCP 服务、事件源并存，SourceMapping 独立配置 | 新增只在 MCP 服务完成，Bot 事件源只选已有一项。切回表单保留草稿 |
| BAW-03 | ProjectBots 创建及 BotGroups 详情均能调整原生收纳 | 删除两处开关及整理动作，按 Agent 能力自动收纳，保留从任务打开子线程 |
| BAW-11 | LiveWorkspace / ThreadComposer 使用 ModelControl；ProjectBots 主要展示子 Agent；ProjectAssistant 以文本展示模型 | 复用普通会话布局与操作状态，保持主控模型、子 Agent、项目助手配置和权限独立 |
| BAW-11 | ProjectBots 详情并列历史和新对话，更多含创建与删除；BotTile 已有删除入口 | 列表负责增删，详情仅保留一个顶部新建，历史移入更多。按需空态中部欢迎和示例，底部固定输入 |
| BAW-11 | conversations.go 的 InitialBotConversation 按所有行判断是否存在，DeleteBotConversation 仅标记移除，UI 在无会话时显示按钮 | 宿主按未移除对话核对并补建，UI 直接选中。删空和重启后仍可输入，不重复创建 |

## BEP 逐项处置

路径默认相对 [internal/live](../internal/live)，UI 相对 [frontend/src/ui](../frontend/src/ui)。按当前产品目标直接替换，以文末清单核对删除范围。

| 已交付 | 实际入口及限制 | 保留或抽取 | 需改造或退出的部分 → BAW |
| --- | --- | --- | --- |
| BEP-01 | `tickets.go` 的 taskGoal 将 mr 映射为 review，`plan.go` 的 Batch.save 同事务 syncTickets | bot_tickets、目标与轮次分离、原有批次投影 | 以最终目标驱动等待。建 MR 后立即绑定 merge 跟进目标，消除提前完成和资源回收窗口 → 06、08 |
| BEP-02 | `assignments.go` 的 recordRound、holdsResources 与 `tasks.go` 的 restartBatches 管理轮次与恢复 | bot_assignments、租约和身份判断 | 等待 MR 时释放执行名额且保留续办资源，恢复时先核对在途动作 → 01、08–09 |
| BEP-03 | `intake.go` 的 producer.accept 同步处理收件、游标与路由，唯一键为实例、账号、事件、修订 | bot_incoming、bot_offsets、bot_routes 的收件与断点能力 | 抽出无派发的证据落库。新增完整检查轮次与快照，页面数据仅进入自主判断路径 → 05–06 |
| BEP-04 | `follow.go` 的 FollowBotTask、linkAfterReply，`bot_follow_mcp.go` 的 continue_task 校验当前消息和原执行 | 材料、解释与原任务绑定 | 新增带回执的工作触发来源，不伪造用户消息、不给解释性追问写权限 → 06、09 |
| BEP-05 | `feedback.go` 的 nextExplanation、recordDecisionRoute 和 `decision.go` 的 ResolveDecision | 原线程排队、引导、决定和回执 | 关联业务决定与活动卡、待处理。区分补充信息、计划许可和原生工具审批 → 09、11 |
| BEP-06 | `event_plugins.go` 的 SetEventSource、resumeSources 会启动启用项，`store.go` 恢复时调用 | 服务身份与审计设计 | 移除独立插件安装、启停和启动恢复入口 → 01、12 |
| BEP-07 | `event_stdio.go`、`event_bridge.go` 的托管进程及本机配对，`examples/event-source` 提供样本 | 收件语义和脱敏样本 | 企业 IM 等外围输入由企业包装为 MCP。删除事件专用托管、配对、重连及第二套 SDK。保留原生 MCP stdio/HTTP → 01、12 |
| BEP-08 | `event_mcp.go` 的 SourceServices、PreviewSourceMapping、mapPage、pollMCP 依赖人工字段和每源定时器 | 原生服务解析、连接、指纹、分页确认及退避 | 主控理解工具和分页，调度按 Bot 触发。退役 JSON 编辑、DTS/MR 模板和按映射固定轮询 → 02、04–05、12 |
| BEP-09 | `event_review.go` 的 reviewObservation、ReadDeliveryEvidence 使用已有交付结果与 MR、分支和 SHA | 远端身份核对、合入和关闭的不同结论 | 衔接交付链接与平台稳定 ID、当前头提交和上游读回，不靠模型声称成功 → 08–10 |
| BEP-10 | `observation.go` 的 chooseSubscription、routeObserved 和 `event_binding.go` 的 requestKey、linkPriorRequest 依赖规则 | 既有负责人优先、跨 Bot 互斥、冲突形成一个决定 | 身份规范化后以任务事实认领。取消用户手填优先级、来源人员、资源筛选及自动规则 → 05–06、11 |
| BEP-11 | `ProjectBots.tsx` 挂载 BotObservation，`LiveDecision.tsx` 使用 ConflictList，`BotBoard.tsx` 展示台面 | 主对话、项目任务、工作台、待处理与跳转 | 移出 ConflictList 的公用决定能力，删除弹窗。展示单卡最新状态、记录抽屉和顶部管理 → 01、03、11 |
| BEP-12 | `continuation.go` 的 configureAuto、queueCorrection、validContinuation 依赖显式订阅、1–2 次预算与同 SHA 限制 | 复验队列、原任务原树原线程和无进展保护 | 自动绑定自己的 MR，以意见修订和提交聚合，允许同一 SHA 后续独立反馈。不再手输次数或检视人 → 08–09 |
| BEP-13 | `event_claim.go` 的 acceptAssignment 按 assigned、actor、assignee、水位、上限创建 mode=read 独立批次 | 单一认领和任务建档事务、授权依据 | 新增授权驱动的创建与派发通路。禁止从只读授权推导写入、禁止先只读再另建修复任务 → 06–07 |
| BEP-14 | `effects.go` 的 effectPlan、ApplyBotEffect 需要原订阅及单次预览，`effect_mcp.go` 依赖写入与读回声明 | 版本核对、受控推送、bot_effects、未知回读和防重放 | 从常驻范围派生逐动作许可。绑定执行者请求，拆开推送与回复，按需 Bot 继续使用手动授权 → 08、10 |
| BEP-15 | [联合记录](../openspec/changes/bot-event-continuity/verification.md) 分开记录十单只读、五十订阅、模拟检视和本地 MCP | 负载样本、真实 CLI 与回环分层、耗时与 Token 口径 | 另验完整单链、两轮检视、单项待决定、静默成本与用户操作数。旧五十订阅不等价于五十次 Agent 唤醒 → 12 |

## 删除顺序与交付限制

产品尚未正式发布，直接采用新结构。没有跨版本迁移、历史事件导入、兼容菜单、双路派发或回退转换工单。按需 Bot 是保留的业务模式。同版本重启与原生线程续办是运行能力。使用全新隔离目录进行验收，不清理真实用户文件。

1. **BAW-01 先撤入口和自动启动。** 从 `LiveDecision.tsx` 抽离对 `BotObservation.tsx` 中 ConflictList 的依赖，保留通用待处理决定。移除 `ToolCenter.tsx` 的事件源页签、`ProjectBots.tsx` 的事件跟进弹窗、`SourceMapping.tsx`、`EventSources.tsx`、独立事件插件启动、配对、安装和对外接口。同步当前菜单断言 `frontend/scripts/live-journey.mjs`。不删除原生 MCP 的 stdio/HTTP、通用插件管理或按需 Bot。
2. **BAW-02 至 10 按依赖抽取并删除专用逻辑。** 先提取服务发现、收件、证据、认领、续办和交付逻辑，再替换 `event_sources`、`bot_subscriptions`、`bot_candidates` 等联接及硬编码来源判断。逐项检查 `store.go`、`projects.go` 建库、`tasks.go` 调度、`event_review.go` 证据、`continuation.go` 复验及 `effects.go` 回读的依赖。内部过渡结构不得重新开放旧入口或成为第二套运行时。
3. **BAW-12 核清删除项。** 产品不再依赖事件源插件、专用桥接、手工映射、显式订阅、旧 DTO、SDK 与演示脚本。移除专用样本前更新现行说明和检查，避免断链。原 BEP 实施记录引用固定提交作为历史依据，不维护第二套运行方式。

## UCD 1.1 独立交接包 SHA-256

- Argus-Bot.html　ee19cbabc8837269cbc92682597144c235fa141ab84139322dafb28529216cb7
- Argus-UCD.pdf　b5e6c00c69bcd6a0a12308432b8b255f6411cff31c0e04740630ce8b78dade80
