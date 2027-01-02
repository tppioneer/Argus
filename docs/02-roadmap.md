# Argus 首版迭代与版本规划

<a id="bne"></a>
## BNE V2.1 · Bot 子 Agent 原生执行（.254 体验版）

[.254 实施范围、运行截图与验证记录](evidence/bne-254/README.md) · 本地回放、云端账号与企业实机分项记录。

以 .252 为对照基线，保留 .253 输入预测改动，BNE-01 至 12 合发。[逐项技术方案与验收](173-bot-native-execution.md) · [架构约束](63-my-bot-architecture.md#bne) · [OpenSpec 清单](../openspec/changes/native-bot-execution/tasks.md)

| 阶段 | 工单 | 前置 | 出口 |
|---|---|---|---|
| 一 · 基础 | BNE-01 | 无 | 保留对照基线，拆分角色能力，绑定任务、尝试、交付和所有权 |
| 一 · 基础 | BNE-02 | 01 | 现有执行配置支持显式信任与有效权限，主控保持固定 |
| 二 · 适配 | BNE-03 | 01、02 | Codex 原生修改、验证、恢复及权限证据 |
| 二 · 适配 | BNE-04 | 01、02 | OpenCode run、ACP 与 DSH ACP 各有能力记录 |
| 二 · 适配 | BNE-05 | 01、02 | Antigravity、ZCode 分来源验证并回读原生状态 |
| 三 · 运行 | BNE-06 | 03–05 | 主控、子任务工具范围分开，强制能力按通道标明 |
| 三 · 运行 | BNE-07 | 01、06 | 统一上下文、工作区租约、续办及移交 |
| 三 · 运行 | BNE-08 | 06、07 | 子任务原生交付，宿主只读核验，MR 原任务持续跟进 |
| 三 · 运行 | BNE-09 | 06–08 | 主控据实代答，用户处理新增决定，独立任务不中断 |
| 三 · 运行 | BNE-10 | 08、09 | 原生证据进入 BTO，单项和批量均有复核及有限补充 |
| 四 · 收口 | BNE-11 | 01–10 | 完成在途对账，撤掉七工具及宿主写入，公共功能回归 |
| 四 · 收口 | BNE-12 | 11 | 五款能力、真实流程、可比负载及人工介入成本报告 |

按编号推进。阶段二先验证原生适配，不提前开放真实写任务。阶段三在受控验证仓联通，阶段四按证据切换。未经证实的通道明确保留已支持范围，不能阻塞其他通道的设计或冒充验收通过。旧写入未停止前不交给新执行者。五款六通道按实证范围开放，待验项目独立跟踪。

## INPUT-11 · 输入框预测（.253）

[后台预测、等待提示与取消归因](172-prediction-background.md)适用于普通会话输入框。Live 与 Mock 沿用同一提示位置。

## INPUT-10 · 输入框预测统计（.252）

[后台统计与验收](171-prediction-statics.md)覆盖可用建议产出率、展示与 Tab 采纳、实际发送、手动命中、已知 token 用量和端到端耗时。复用本机性能诊断，不增加配置项。

## INPUT-09 · 输入框预测（.251）

[方案与验收范围](../openspec/changes/codex-composer-predictions/design.md) · [验证记录](../openspec/changes/codex-composer-predictions/verification.md)。覆盖普通会话、独立模型、后台习惯学习、轻量直连和原生隔离调用，Mock 全程模拟。

## PERF-02 · Windows 长会话持续验证

[独立执行 #123 长测](170-windows-chat-soak.md)，在主线发布之外按需运行。主流程、长时间资源变化及用户现场验证分开记录。已完成 7204 秒连续验证和三档对照。交互主流程通过，#123 保留开放，继续定位 WebView2 渲染进程私有提交量增长。

.251 已完成同进程静置、五组短测和两组等时长长测。断开调试后首末半小时私有提交量仍增加 228.92 MiB，下一步用普通构建分离历史切换和持续追加的影响。


## WIN-01 · Windows 会话与首次使用

[六项修复及验收](169-windows-quality.md) · [OpenSpec](../openspec/changes/repair-windows-conversations/design.md)。0.6.0.250 合发 #135、#134、#133、#132、#123、#136。#135 现场复核和 #123 Windows 长时间观察单列。输入预测由 PR #131 独立跟踪。

<a id="bto"></a>
## BTO · 我的 Bot 任务编排与独立复核

P0 先做 BTO-01 目标与计量、02 原回复与事实、03 汇总内逐项复核，核对后做 04 同范围续办和交付。P1 做 05 合并只读派发、06 上下文统一。P2 做 07 前台线程对照、08 七组复测及工程主流程。合发一个体验版。 BTO-01 至 08 已完成开发和云端验证，前台线程复用仅作实验。见[验收记录](168-bto-verification.md)、[技术方案与验收](167-bot-outcomes.md)和[OpenSpec](../openspec/changes/review-bot-outcomes/design.md)。

## BEX-11 · Bot 执行稳定性与弹窗（.248）

接续 .247，见[设计与验收](../openspec/changes/stabilize-bot-dispatch/design.md)和[实施与实测记录](166-bex-stability.md)。P0 先修多行派发与快速确认，P1 清除移交等待残留并分测优化 OpenCode 建连。合入 UCD 1.3 两处弹窗修订。验收采用相同材料七次云端实测、前端明暗及缩放对照和主流程验证，合发一次体验版。

<a id="bex"></a>
## BEX-01 至 BEX-10 · 我的 Bot 执行配置与子任务移交（UCD 1.3，.246）

接续 Windows .245（967180f）。本轮 BEX-01 至 BEX-10 合发 .246，见[实施与验证](164-bex-implementation.md)。保持创建后主控 Agent 固定，不安排主控切换、主控移交或相关重授权工单。UCD 1.3 仅覆盖[指定交互](04-frontend.md#bex)，其余按 BAW 交付基线。本轮一次推送、一次体验版。

[OpenSpec](../openspec/changes/unify-bot-execution/proposal.md) · [架构](63-my-bot-architecture.md#bex) · [代码复用表](../openspec/changes/unify-bot-execution/design.md) · [任务清单](../openspec/changes/unify-bot-execution/tasks.md) · [验收矩阵](../openspec/changes/unify-bot-execution/verification.md)

| 阶段 | 顺序与依赖 | 阶段出口 |
| --- | --- | --- |
| P1 配置基础 | BEX-01 配置、目录与修订 → BEX-02 创建与统一编辑 | 一处管理主控模型、执行者、模型池与并发。创建后主控固定。功能未接通的选择不提前开放 |
| P2 统一分配 | 接 P1，BEX-03 主控快捷模型 → BEX-04 手动派发及队列 → BEX-05 主动范围复核 | 同一个 Bot 两种来源共用策略。四单并发三可追踪，确认前主动策略保持原样 |
| P3 新任务例外 | 接 P2，BEX-06 自然语言单次指定 | 由本轮原话提出，确认后只覆盖所选新任务，下一项仍走默认 |
| P4 在途任务 | 接 P3，BEX-07 单项停稳和预览 → BEX-08 确认、恢复与接手 | 可从同一任务继续，任一时刻只有一个执行者。先开放具备完整闭环的手动任务 |
| P5 续办与收口 | 接 P4，BEX-09 回执、检视续办与同版恢复 → BEX-10 视图及分层验收 | 同一 Ticket 持续跟进，原主控只汇总有效结果。按通道证据开放，未实测项单列 |

BEX 实施记录见上。企业现场和跨通道原生验证单列。BAW-01 至 BAW-12 不重开。下方 UCD 1.1 索引仅适用于 .245 原交付。

### UCD 1.1 · 实施与验收索引

以 39 屏 UCD 1.1 取代 V1 原 15 屏编号。下文旧图号仅供追溯。01–08 按需批量与并发补位，09–15 详情、历史和主控，16–19 普通会话与项目助手，20–26 新建、服务与工作范围，27–34 存量、增量、交付、检视与记录，35–38 决定与管理，39 卡片删除。1380 × 900、100% 下比对明暗主题，原型导航条不计入窗口。

按需批量为默认路径，示例只填草稿。两种 Bot 均可接收新指令。用户消息持有原话依据，定时检查持有检查轮与证据，两条路径共享任务队列，不共享扩大授权。四单并发三仅为验收样例。从 PERF-01 .244 接续，保留按需读取任务回复。

## PERF-01 · Windows 进程与性能诊断

Windows 0.6.0.244 交付进程描述和本机性能诊断，现场长时观察另行记录。见[设计与验收](162-windows-performance.md)。

<a id="baw"></a>
## BAW-01 至 BAW-12 · 我的 Bot 自主工作 V1（.245 体验版）

在 PERF-01 .244 上按 BAW-01 至 BAW-12 顺序集成，统一交付 Windows 0.6.0.245。保留手动批量，新增按需开启的定时检查。首次使用需用户明确核对工作范围。按全新工作区和同版恢复核对，旧插件不自动转成新规则。企业平台联测与正式版放行独立记录。见[实现、截图和验证分层](163-baw-implementation.md)。

[原型与 BEP 处置表](162-bot-proactive-work.md) · [架构](63-my-bot-architecture.md#baw) · [技术设计](../openspec/changes/bot-proactive-work/design.md) · [工单](../openspec/changes/bot-proactive-work/tasks.md) · [验收门槛](../openspec/changes/bot-proactive-work/verification.md)

| 阶段与依赖 | 单线顺序 | 最低放行证据 |
| --- | --- | --- |
| P1 精简与授权，依赖 BEP-15 | BAW-01 移除旧入口、抽取共用能力 → BAW-02 MCP 服务新增与单项选择 → BAW-03 创建、范围确认与自动收纳 | 按需 Bot 可用，独立事件源不再启动，原型 01–04 创建仅一项服务，已确认上限可查看。此时不自动执行 |
| P2 只读检查，依赖 P1 | BAW-04 到期唤醒 → BAW-05 工作记忆与完整基线 | 3 张存量到 4 张当前记录，仅多出 1 个候选，静默检查与恢复可追溯，尚不写仓 |
| P3 独立执行，依赖 P2 | BAW-06 唯一认领与派发 → BAW-07 隔离修复与验证 → BAW-08 首次交付与自动跟进 | 分别开放只读、本地修复、提交 MR。样本一张单一个责任任务，实际测试证据和 MR 读回齐全，进入等待。未放行后续写入 |
| P4 检视闭环，依赖 P3 | BAW-09 意见判断和原线程复验 → BAW-10 同分支再交付与回复 | 复验先独立验收。后续有推送、回复两份回执，平台确认合入，DTS 状态保持，零逐单操作 |
| P5 客户端收口，依赖 P4 | BAW-11 统一输入区、详情导航、空态与三视图 → BAW-12 联合验收与依赖清理 | 待处理从 P1 起持续可用。补齐 01–15、06b、09-dark 及[交互补充](04-frontend.md#baw)对照，核对删空补建和两类输入区，按能力放行。产品无独立事件源依赖 |

前置阶段只开放已验证的能力，所有新路径默认需要用户显式开启。P5 前仅分阶段试用。现场系统条件不足时标记待验，不能声称企业闭环通过。BEP 保留历史编号，不重开其已交付工单。

<a id="bep"></a>
## BEP-01 至 BEP-15 · Bot 持续跟进与事件源插件

依据 [PR #121](160-bot-superagent-autonomy.md)，以 .228 为核对基线，.229–.243 交付体验范围，企业现场待验项见[联合记录](../openspec/changes/bot-event-continuity/verification.md)，实施状态见[逐版本记录](161-bep-implementation.md)。按编号单线推进，上阶段有证据再启用下一阶段。原 BC、EV 编号仅作追溯，不重复立项。不占用现有版本号，不改变既有 GA 验收与发行规则。

[Bot 架构](63-my-bot-architecture.md#bep) · [逐项技术方案](../openspec/changes/bot-event-continuity/design.md) · [工单清单](../openspec/changes/bot-event-continuity/tasks.md) · [验收场景](../openspec/changes/bot-event-continuity/specs/bot-event-continuity/spec.md)

| 阶段 | 依赖与开发顺序 | 放行依据 |
| --- | --- | --- |
| P1 任务基础 | 从 BG-05 开始。BEP-01 独立任务与迁移 → BEP-02 执行历史与恢复 | 核对旧批次、决定、原线程与台面。等待释放名额，保留工作树，重启不重发 |
| P2 事件与职责 | P1 后。BEP-03 收件和确认 → BEP-04 原任务归属与语义 → BEP-05 续办和决定回传 | 本地样本与直接追问走通，补日志不重派，解释不写入，同一决定和结果各处理一次 |
| P3 可插拔接入 | P2 后。BEP-06 装卸与设置 → BEP-07 协议、SDK 与 IM 外挂 → BEP-08 MCP 模板与采集 | 样本可独立装卸，两个 MCP 模板共用调度，空查询不调模型。仅开放采集与查看 |
| P4 只读试点 | P3 后。BEP-09 MR 与检查身份 → BEP-10 认领预演 → BEP-11 原有界面联动 | 企业来源按实测能力列出。两 Bot 同一请求最多一项拟认领，观察无派发和业务写入，状态可追到原任务 |
| P5 分步启用 | P4 后。BEP-12 原任务续办 → BEP-13 按规则接新任务 → BEP-14 再推送和独立写入 | 三项分别验收和开关，开发依赖不要求用户同时启用。新单独立授权，写入可回读，停止后不重启，未验证动作保持关闭 |
| P6 联合验收 | P5 后。BEP-15 五款 Agent、企业现场与用户负担对照 | 十单并发三，两个 Bot，五十订阅五条变化。核实无重复执行、错误认领、遗漏决定及越权写入。记录耗时、Token 与人工转贴次数 |

每项留存版本、变更范围、验证环境、输入、预期与实际结果、证据和遗留限制。明确区分本地样本、真实 CLI、企业 MCP、IM 外挂。现场未提供的能力保留待验证，不能替代为模拟通过。

## BG-01 至 BG-05 · Bot 会话收纳

Windows 0.6.0.228 已按 BG-01 本地归属、BG-02 Codex、BG-03 OpenCode、BG-04 多来源、BG-05 联合验证顺序一次交付。[开发工单](../openspec/changes/bot-native-groups/tasks.md)。见[设计与验收](159-bot-native-groups.md)。

## PA-13 · 项目助手复核与历史知识

Windows 0.6.0.227 按 P0 可靠性、P1 分级与证据、P2 历史授权、七轮实测合并交付。[工单](../openspec/changes/reliable-project-assistant/tasks.md) 见[技术方案](158-assistant-review.md)和[七个场景复测](../openspec/changes/reliable-project-assistant/verification.md)。

## PA-12 · 只读项目助手

Windows 0.6.0.226 按授权迁移、工具隔离、模型分析、界面和主流程验证顺序交付。见[工单](../openspec/changes/project-context-agent/tasks.md)。 见[设计与契约](157-project-context-agent.md)。本节优先于 PA-11 的旧检索策略。 [验证记录](../openspec/changes/project-context-agent/verification.md)

## UI-08 · 桌面交互一致性（Windows 0.6.0.225）

将 #113 至 #118 作为同一批交付。 见[交互与验收](156-desktop-consistency.md)。

## PA-11 · 项目助手 V4（Windows 0.6.0.224）

PA-11 为单个 Windows 工单，P1 只读、P2 记忆、P3 复用、P4 并发、P5 协调复核依次集成。每阶段按 [工单表](../openspec/changes/project-assistant-evidence/tasks.md) 留证。 详见[架构与契约](155-assistant-evidence.md)和[验收](../openspec/changes/project-assistant-evidence/specs/project-assistant/spec.md)。本次[验证记录与截图](../openspec/changes/project-assistant-evidence/verification.md)。

## EXT-15 · 输入框、首次设置及跨 Agent 复制（.223）

#106–#111 按产品负责人要求合并为一个交付批次。见[交互设计](../openspec/changes/copy-native-tools/design.md)和[验证记录](../openspec/changes/copy-native-tools/verification.md)。

<a id="pa"></a>
## PA · 项目助手 V2.1（Windows 0.6.0.222）

基于 .220 按 A、B、C 三个阶段合并交付。各通道的证据与尚未实测的部分见[验收记录](../openspec/changes/add-project-assistant/verification.md)。按需响应和主动协助均保留会话自动纳入。原 PA-07 已撤项，其他工单保留编号。

[OpenSpec](../openspec/changes/add-project-assistant/proposal.md) · [架构与复用清单](154-project-assistant.md) · [工单](../openspec/changes/add-project-assistant/tasks.md) · [16 屏与六通道验收](../openspec/changes/add-project-assistant/verification.md)

| 阶段 | 工单 | 技术交付 | 通过标准 |
| --- | --- | --- | --- |
| A 项目配置与观察 | PA-01 | 项目设置、独立角色、固定选模和增量迁移 | 默认关闭，启用预选主动协助，两个项目独立，既有模型偏好不变 |
| A | PA-02 | 回执消费者、本地用户来源、自动纳入和退出 | 已有六个，首次发送后七个，原生索引在 Argus 续聊后才计入 |
| A | PA-03 | 侧栏入口、项目概况和原会话返回 | 不占十条名额，按需响应后台调用 0 |
| B 分析与确认 | PA-04 | 仅分析的隔离运行、项目问答、证据引用 | 能指出缺少回执，模型不可用时保留本地状态，无隐式替换 |
| B | PA-05 | 主动协助、合并触发、简报与稍后处理 | 一个新结果一份建议，确认前无补发 |
| B | PA-06 | 原会话追加、用户来源及原生一致性校验 | 用户确认后同线程一次追加，草稿和队列保持，动作回执可定位 |
| C 结果与验收 | PA-08 | 真实结果、活动时间线和决定回跳 | 区分报告和验证，原请求只结算一次 |
| C | PA-09 | 切档、停用、恢复、项目身份变化和用量 | 停止新动作，保留记录，恢复不重发，分开记录两类调用 |
| C | PA-10 | V2.1 十六屏与五产品六通道，Bot 和普通会话复核 | 按能力列证据和缺口，Mock、实机与外部服务结论分开 |

阶段 A 完成后开放项目观察。阶段 B 在 A 上开放问答、建议和用户确认后的跟进。PA-06 完成后直接进入 PA-08，依次核对结果、生命周期和全链路。

## HIST-01 · 恢复已解除关联的会话（.220 开发分支）

[设计](../openspec/changes/restore-native-links/design.md) · [验收记录](../openspec/changes/restore-native-links/verification.md) · 解除原生会话关联前确认。在「归档与回收」查找并恢复之前解除的会话，沿用原线程。

## UI-07 · 桌面输入框与模型偏好（.219 开发分支）

[设计](../openspec/changes/chat-composer/design.md) · [验收记录](../openspec/changes/chat-composer/verification.md) · 在输入框合并 Agent、模型和强度入口。Agent 详情保存各模型默认强度及新会话运行中按 Enter 的行为。队列支持就地编辑、排序、引导和移除。

<a id="agx"></a>
## AGX-01 至 AGX-10 · Agent 扩展架构（.217）

基于 .216 完成 AGX-01 至 AGX-10 实现，合发 .217 体验版。默认保留五产品六通道。独立样例、旧库回读与各通道实测范围见验收表，真实账号和 Windows 现场项目分开跟踪。

[架构设计](153-agent-extensibility.md) · [OpenSpec](../openspec/changes/decouple-agent-adapters/proposal.md) · [工单清单](../openspec/changes/decouple-agent-adapters/tasks.md) · [五产品六通道验收表](../openspec/changes/decouple-agent-adapters/verification.md)

| 顺序 | 优先级 | 交付内容 | 通过标准 |
| --- | --- | --- | --- |
| AGX-01 | P0 | 注册中心与安装目录 | 默认五产品六通道，程序选择、检测和引导与基线一致 |
| AGX-02 | P0 | 身份、绑定和能力契约 | 存量键不变，OpenCode 一产品两通道，按安装和会话核实能力 |
| AGX-03 | P0 | 前端目录化 | 设置、新建、切换等入口共用目录，保留布局和 Mock 隔离 |
| AGX-04 | P0 | 执行提供者与事件路由 | 六通道保持消息、交互、队列、恢复和状态归属 |
| AGX-05 | P0 | 动态负载和选模 | 双通道合计正确，主控固定、执行池和普通游标独立 |
| AGX-06 | P1 | 原生会话提供者 | 身份核对、续聊、同步与本地移除记录保留 |
| AGX-07 | P1 | 权限和请求适配 | 原生生效与预设分开，审批只回复来源请求 |
| AGX-08 | P1 | Bot 角色接入 | 角色独立准入，委派、隔离、交付授权、唤醒及汇总不变 |
| AGX-09 | P1 | MCP、Skill 和原生配置来源 | 授权按工具生效，作用域和回读一致 |
| AGX-10 | P0 | 接入指南、样例和兼容验收 | 标准 ACP 样例接入仅新增文件，默认构建与旧数据通过复核 |

AGX-02 后冻结身份映射，AGX-05 后核对消息和模型，AGX-09 后核对历史与授权。未证实兼容时保留原路径。社区只交付通用机制及中性样例，企业定制由内部仓库维护。

## FIX-102 · 0.6.0.216

[工作台与会话页顶栏跳动](https://github.com/tppioneer/Argus/issues/102) · 统一使用 46px 顶栏。Chromium 模拟工作区从工作台依次切到已有会话、新建会话再返回，覆盖 1000×600、1340×836、明暗主题、项目栏展开和收起以及长标题。四组切换中，分隔线、导航起点和窗口按钮中心均无纵向偏移。[PR #103 的 Windows CI](https://github.com/tppioneer/Argus/actions/runs/52794045572) 已通过窗口 DPI、WebView2 工作台与会话重开检查。逐帧位置测量来自 Chromium 模拟工作区。

[合并提交](https://github.com/tppioneer/Argus/commit/ced5c7b29f114fc4ad7821931ef5566aa4efb426) 的标题沿用了最初的 .211，客户端、前端和发布说明均为 .216。以本条验收记录的提交触发 .216 体验版构建。

## SCENE-03 · 0.6.0.215

[主题装扮规范 v2 与圣诞雪景重做](../openspec/changes/scene-v2-and-snow/design.md) · #100 升级声明式装扮规范至 v2（保留 v1 向后兼容，新增顶部/四角锚点、镜像与混合模式、常驻微动效、自定义粒子与低频天际划过 `flyby`），重做内置「圣诞雪景」素材与渲染引擎，并将装扮画布隔离至底层 `z-index: -1` 确保圣诞雪橇不从用户与 Agent 正文框正面飞过。[验收记录](../openspec/changes/scene-v2-and-snow/verification.md)

## LIC-01 · 0.6.0.213

[#39](https://github.com/tppioneer/Argus/issues/39) 第一阶段：根目录 MIT `LICENSE`（© 2026 tppioneer），三种发布包附带 `LICENSE.txt`；`frontend/scripts/notices.mjs` 在构建时按锁文件重新生成前端第三方声明；README、发布页与 [Code signing policy 与隐私说明](126-signing-preparation.md) 说明未签名状态和首次运行提示；安装程序默认目录改为 `Argus`，已有安装沿用原目录。本地 `npm run verify` 通过；打包、安装升级与发布附件以 Windows CI 为准。SignPath 申请待维护者递交。

## FIX-92.2 · 0.6.0.210

修复初次设置「为所选 Agent 一键开启完全访问 / YOLO」确认弹窗被 `.sync-form > *` 覆盖 `margin-inline` 导致偏左的问题，改为通过 `createPortal` 挂载到 `document.body` 并收窄选择器为 `.sync-form > :not(dialog)`。

## BS-05 至 BS-07 · Bot 模型与编排

在 .210 上依次完成 BS-05 固定主控和子池 → BS-06 减少材料输入 → BS-07 缩短编排及四模型复测，合发 Windows 体验版 .212。[四模型复测](152-bot-model-routing.md) · [设计与验收](../openspec/changes/bot-model-routing/design.md)

## .209 后的 Codex 验证范围

日常 CI、手动复测与云端联验只运行 Codex CLI 0.179.0。保留同版本多进程、流式、排队、引导及恢复主流程。客户端继续动态适配本机版本。历史报告和历史发布证据沿用当时的验收范围。

## BS-01 至 BS-04 · Bot 稳定性

按 BS-01 派发收口 → BS-02 单层委派 → BS-03 统一模型选择 → BS-04 定向检测与复测推进，在 .208 基础上合发 .209。[云端复测](151-bot-stability.md) · [设计与验收](../openspec/changes/bot-stability/design.md)

## FIX-92.1 · 0.6.0.208

修复初次设置页标题栏窗口控制按钮左移偏移，以及 `.sc-switch` 开关（初次设置一键 YOLO、同步自动开关）关闭态圆点居中未左对齐与悬停样式问题。

## FIX-92 · 0.6.0.207

[会话体验、项目同步与默认权限修复](../openspec/changes/fix-92-101/design.md) · #92 历史会话首次打开防重复闪烁与去灰、#93 深色「立即引导」对比度、#94 Codex 单项目合并显示、#95 延后注册默认目录与升级清理、#96/#99/#101 首次设置一键完全访问/YOLO 与按 Agent 默认权限（含 Antigravity 启动参数与 ZCode 4.2.4 协议探测）、#98 推理强度两字定宽。按[验收清单](../openspec/changes/fix-92-101/tasks.md)核对后合发。

## Bot 工具授权 V3.1

[0.6.0.206 开发和现场验证记录](150-bot-tools.md)

MCP-01 至 MCP-04 完成 Codex，05 抽离主控，06 至 09 分别接入 ZCode、OpenCode、Antigravity、DSH，10 联合验收。按本次指令合发一个体验版本。 [技术方案](../openspec/changes/bot-tool-grants/design.md) · [验收](../openspec/changes/bot-tool-grants/tasks.md)

## UI-FIX-89 · 0.6.0.205

[工作区交互修复](../openspec/changes/align-workspace-controls/design.md) · #89 创建 Bot 的项目与主控菜单、#90 侧栏项目移除、#91 提问导航对齐。按[独立验收项](../openspec/changes/align-workspace-controls/tasks.md)核对后合发。

## HIST-88 · 0.6.0.204

[Codex 用户问答回放 #88](../openspec/changes/render-codex-question-replies/design.md) · 普通对话实时、导入和恢复共用只读展示，保留原文和附件。验收覆盖多项问答、查看原文及重启后继续同一会话。

## 对话输入 V1 · INPUT-01–08

INPUT-01 → 02（文件优先）→ 03 Codex → 04 OpenCode → 05 ZCode → 06 DSH → 07 Antigravity → 08 统一交互与验收。合发 .203。 [实现与验证](149-conversation-input.md) · [设计](../openspec/changes/unify-conversation-input/design.md) · [验收](../openspec/changes/unify-conversation-input/tasks.md)

<a id="agent-tools"></a>
## PR #87 · 工具与技能 · 原生安装专项

[五款 Agent 与来源](145-agent-tools-review.md) · [OpenSpec](../openspec/changes/manage-agent-tools/proposal.md) · [任务](../openspec/changes/manage-agent-tools/tasks.md) · [验收](../openspec/changes/manage-agent-tools/verification.md)

[原端联验范围](147-extension-matrix.md) · [R6 部署与验收](148-bot-readonly.md)

以 Windows .186 为基线，[按工单记录交付和待验项](146-extension-delivery.md)。原生客户端是生效配置的唯一来源。主线按编号推进，前置列只标关键依赖，个别产品受限时保留原生引导并继续其他已具备条件的组合。未取得证据的组合不能标为已支持。保留整窗设置中心和新版 R6。

| 阶段 | 工单 | 前置 | 交付与退出条件 |
| --- | --- | --- | --- |
| P0 核实 | EXT-01 实例与原生能力 | 设计确认 | 按五款 Agent 及实际通道登记 CLI 帮助、原生配置根、共享目录、用户与项目能力、可回读依据。每项标明直接操作、原生引导、智能协助或仅发现 |
| P1 原生管理 | EXT-02 设置中心与发现 | 01 | [整窗导航](04-frontend.md#settings-navigation)及三页签，按实例和项目展示五款原生清单、提供方与状态。外部修改可刷新，返回恢复工作区 |
| P1 | EXT-03 安装预览与核验 | 01、02 | 共用预览、受影响范围、版本固定、同名冲突、备份、确认、逐目标回读与操作记录。用 Mock 走通，真实端先只读 |
| P1 | EXT-04 Codex 与 MCP 安装 | 03 | 接入 URL、命令或 JSON 预览和官方注册。区分 npm 按需运行与显式安装。退出 Argus 后原端可见，已有服务保留，新建及续聊分别核对 |
| P1 | EXT-05 ZCode 原生路径 | 03、04 | 桌面内置与独立版分列，连接原生设置或已核实接口，预警兼容配置被遮蔽，登记插件来源、信任和原会话证据 |
| P2 市场与安装 | EXT-06 市场发现 | 02、03 | 接入 MCP Registry、skills.sh 或 Skills CLI、GitHub 和原生插件目录。检索、来源详情、版本与离线状态可核对。浏览不执行安装 |
| P2 | EXT-07 Skill 安装 | 03、06 | 本地目录、ZIP、GitHub 和技能市场，预览后复制完整资源或用已验证的 Skills CLI。共享根一次写入并逐 Agent 复查 |
| P2 | EXT-08 原生插件市场 | 06、07 | 按生态管理源，区分添加市场和安装插件，展示组件、钩子与授权。官方安装或跳转后回读，不重复注册附带能力 |
| P2 | EXT-09 OpenCode、DSH、Antigravity | 04–08 | 逐产品接通原生操作或可复核的原端引导。实测 CLI 与 ACP 配置可见性，核对原生客户端和 Argus 的差异 |
| P3 体验与维护 | EXT-10 智能安装与提示词 | 03、09 | 复制脱敏提示词，或由用户选定普通 Agent 在独立会话中提出方案、获准执行。验收跨 Agent、部分完成和独立复查 |
| P3 | EXT-11 普通会话引用 | 02、07–09 | 工具实际状态，`/`、`$`、`@` 原生引用，草稿、排队与切换复核。未经证实的能力仅浏览 |
| P3 | EXT-12 更新、停用与卸载 | 03、07–10 | 逐对象核实归属、变更及还原能力，保留用户改动、共享依赖和其他插件。无可靠操作时转原生管理 |
| P3 | EXT-13 五端与并发联验 | 09–12 | 核对原生独立使用、普通新建与恢复、热加载或重启、六加二并发、变更竞争与耗时。发布逐通道支持清单 |
| P4 Bot | EXT-14 主控只读查询与强制委派 | 03、13、主控隔离及上游只读证据 | 只通过唯一内置端点暴露明确批准的查询，逐调用复核。按[八项专项验收](../openspec/changes/manage-agent-tools/verification.md#r6)核对撤回、汇总及委派 |

**首批可体验范围**　01–05 先验证从设置添加一个 MCP 到原端可用的全流程。至少要有一个 Codex 真实路径通过，ZCode 完成原端引导、只读核对及影响预警。仅有引导时明确标注，不能宣称支持自动安装。06–09 扩充市场、Skill、插件及五款覆盖，10–13 完成智能安装和维护。14 独立核实 Bot 权限，普通安装不依赖 Bot。

**替代关系**　取消 Argus 独立生效库、普通会话配置注入、继承计算和通用网关建设。原 06–08 的引用归 11，原 10 的隔离归 13，原 11 的技能及插件归 07、08、12，原 12 的原生持久化提前到 03–05。OAuth 优先交给原生客户端。跨会话历史片段另议。保留既有 GA-03 的现场确认，后续开发按 [REL-01](104-github-releases.md) 留证。本次文档变更不发版。

## BV5-18 · Windows .186 · Bot 对话链接

复用普通会话打开器，按消息与工作区核对来源并交付 Windows .186。 [技术设计](../openspec/changes/bot-references/design.md)

## Windows .185 · FIX-84 · #84、#85、#86

先修复模型发现与分档滑条，再完成 Bot 卡片菜单与批量本地归档，共用一次主流程验收和体验版发布。 [Windows .185 设计](../openspec/changes/session-and-bot-185/design.md)

## Windows .184 · WB-13 · #83

已实现 Bot 与台面一对一绑定、最近五段切换、全量待办、单中心画布和双向导航。[验证记录](../openspec/changes/bot-board-v3/verification.md) · [Bot 工作台 V3](../openspec/changes/bot-board-v3/design.md)

## Windows .183 · FIX-82

#82 处理 Antigravity 普通会话持续输出的时限和中断诊断。 [Windows .183 方案](../openspec/changes/agy-turn-progress/design.md) · [验证记录](../openspec/changes/agy-turn-progress/verification.md)

## Windows .182 · FIX-81

#81 调整用户消息和立即引导的操作行，保留完整原文和草稿。 [Windows .182 方案](../openspec/changes/align-prompt-tools/design.md) · [验证记录](../openspec/changes/align-prompt-tools/verification.md)

## Windows .181 · FIX-80

#80 主会话提问导航，覆盖逐条跳转、手动滚动和恢复跟随。 [Windows .181 方案](../openspec/changes/navigate-question-history/design.md) · [验证记录](../openspec/changes/navigate-question-history/verification.md)

## Windows .180 · FIX-79

#79 统一已打开会话和同步索引的重命名范围。 [Windows .180 方案](../openspec/changes/sync-session-title/design.md) · [验证记录](../openspec/changes/sync-session-title/verification.md)

## Windows .179 · FIX-78

修复 #78 ZCode 续聊占用核验提示和 #77 Windows 首次启动位置。[方案](../openspec/changes/diagnose-zcode-restore-window/design.md) · [验收](../openspec/changes/diagnose-zcode-restore-window/verification.md)

## Windows .178 · FIX-75

按 #75 独立会话、#71 ZCode 归档、#76 文件预览、#74 续聊进度、#73 台面操作、#72 会话行对齐交付。[方案](../openspec/changes/fix-session-workspace/design.md) · [验收](../openspec/changes/fix-session-workspace/verification.md)

## REL-03 · GitHub 体验版说明

从下一版开始，发布页先介绍基础功能，再列出新增功能和修复范围。仅调整发布流程，不单独发布客户端。[编写规范](104-github-releases.md#版本说明)

## Windows .177 · SCENE-02

改善自然降雪、推雪与回落，修复任务栏数字锯齿，使用黑底白字。[设计](../openspec/changes/refine-snow-and-badge/design.md) · [验证记录](../openspec/changes/refine-snow-and-badge/verification.md)

## Windows .176 · AG-41 / WIN-01 / SCENE-01

依次处理 #69 引导回执、#68 Windows 后台提醒、#70 可导入的会话主题。[技术方案](../openspec/changes/attention-and-scenes/design.md) · [验收](../openspec/changes/attention-and-scenes/verification.md) · [装扮制作](scenes/README.md)

## Windows .175 · PERF-08 / PROJ-01

先处理 #67，复用连接核对压缩历史并给出前后数据。再处理 #66，区分移除与隐藏。合并发布，#39 暂缓。 [设计](../openspec/changes/resume-and-remove/design.md) · [性能对照和验收](../openspec/changes/resume-and-remove/verification.md)

## AG-35 至 AG-40 · Windows .174

- AG-35 · 公共契约、逐条消息和执行身份
- AG-36 · ACP 公共实现与 OpenCode 双通道
- AG-37 · DSH 模型元组与推理档位
- AG-38 · ZCode 同模型调档与容量校准
- AG-39 · Antigravity 原生选项和事件
- AG-40 · 统一界面、轮询、主流程验证与交付

合并交付一个体验版。[统一设计](../openspec/changes/unify-agent-effort/design.md) · [主流程验证](../openspec/changes/unify-agent-effort/verification.md)

## UI-06 · Windows .173

承接 .172。先更新能力发现和逐轮校验，再接入常驻控件与轮询偏好，最后以 Windows 真机宿主和回环服务验证并自动发布体验版。 [UI-06 设计](../openspec/changes/codex-effort-context/design.md)

## UI-01 至 UI-05 · Windows .168 – .172

按主题、标题栏、侧栏、对话、输入区依次交付。[工单](../openspec/changes/argus-ui-v3/tasks.md) · [验证](../openspec/changes/argus-ui-v3/verification.md) [V3 设计](../openspec/changes/argus-ui-v3/design.md)

## UI-DISPLAY-01 · Windows 0.6.0.167

V2 排版与窗口。先实现存储和窗口恢复，再接入两套工作区，最后复核桌面截图和发布。 [V2 设计](../openspec/changes/display-window-v2/design.md) · [工单](../openspec/changes/display-window-v2/tasks.md) · [验证](../openspec/changes/display-window-v2/verification.md)

## UI-CHAT-01 · Windows 0.6.0.166

普通聊天与 Bot 对话正文统一为 15px / 27px，保留项目列表和侧边栏排版。[设计](../openspec/changes/unify-chat-typography/design.md) · [验收](../openspec/changes/unify-chat-typography/tasks.md) · [渲染复核](../openspec/changes/unify-chat-typography/verification.md)

## FIX-65 · Windows 0.6.0.165

#65 · 统一 Bot 回执和总结排版，句尾与来源成组换行。[渲染复核](../openspec/changes/align-bot-sources/verification.md) · [设计](../openspec/changes/align-bot-sources/design.md) · [验收](../openspec/changes/align-bot-sources/tasks.md)

## SYNC-09 · Windows 0.6.0.164

#63、#64 · 解释会话不可用原因，允许显式本地归档与离线恢复。[实施记录](144-local-archive.md) · [设计](../openspec/changes/explain-and-archive-unavailable-sessions/design.md) · [验收](../openspec/changes/explain-and-archive-unavailable-sessions/tasks.md)

## ZC-12 · Windows 0.6.0.163

已分离会话发现和原线程恢复，核对工作目录和当前消息分支，明确失败原因。[实施与验证](143-zcode-linked-history.md) · [ZC-12 设计](../openspec/changes/restore-linked-zcode/design.md) · [验收](../openspec/changes/restore-linked-zcode/tasks.md)

## ZC-08 至 ZC-11 · Windows 0.6.0.162

已完成占用核实和恢复、凭据请求协商、自定义模型与 MCP 依赖核对、诊断提示和主流程验证。[实施与现场复核](142-zcode-recovery.md) · [ZC-08 至 ZC-11 设计](../openspec/changes/recover-zcode-session/design.md) · [验收](../openspec/changes/recover-zcode-session/tasks.md)

## AG-29 至 AG-34 · Windows 0.6.0.161

已完成公共权限契约、ZCode 原生切换、Antigravity ACP、OpenCode 自动审批、DSH 进程预设及统一界面验收。六项合发一次体验版。[实施与验证](141-agent-session-access.md) [AG-29 至 AG-34 设计](../openspec/changes/unify-agent-session-access/design.md) · [验收](../openspec/changes/unify-agent-session-access/tasks.md)

## AG-28 · Windows 0.6.0.160

已支持普通 Codex 会话权限切换、原生策略回显和授权历史。 [实施与双版本联验](140-session-permissions.md) · [AG-28 设计](../openspec/changes/session-permission-controls/design.md) · [验收](../openspec/changes/session-permission-controls/tasks.md)

## SYNC-08 · Windows 0.6.0.159

已支持五款 Agent 同步会话的本地管理，按明确的原端证据跟随归档变化。 [实施与验证](139-synced-session-management.md) · [SYNC-08 设计](../openspec/changes/manage-synced-sessions/design.md) · [验收](../openspec/changes/manage-synced-sessions/tasks.md)

## Windows 0.6.0.158 · [原生权限与 Bot 管理](../openspec/changes/restore-native-agent-permissions/tasks.md)

已实现 #61、#62 卡片统计、并发和删除，#59 连接诊断和手动重试，#58、#60 原生权限和待处理。主控继续只编排。见[实施与验证](138-native-permissions.md)。

## ZCode 桌面版 · Windows 0.6.0.157

[OpenSpec](../openspec/changes/connect-zcode-desktop/proposal.md) · [实施和验收](137-zcode-desktop.md)。沿用既有五款 Agent 计划，六项合并一次体验版。

| 工单 | 范围 | 验收 |
| --- | --- | --- |
| ZC-02 | 桌面发现 | 无全局 CLI 也可选择，保留手动覆盖 |
| ZC-03 | 模型与身份 | 两个自定义模型可区分，授权由 ZCode 管理 |
| ZC-04 | 原生读取 | 只读识别项目与消息，沿用同步去重 |
| ZC-05 | 内置服务 | 流式收发、停止和排队，按能力开放引导 |
| ZC-06 | 双向续聊 | 同 ID、同项目、会话互斥、Bot 隔离 |
| ZC-07 | 设置和发布 | 引导与实际能力一致，记录验证层次并合发 |

<a id="bt-plan"></a>
## 我的 Bot · 按目标自主执行

从 PERF-07（Windows 0.6.0.144）继续。**已推进至 BT-12.1，详见[实施与验收记录](136-bot-delivery.md)。** 按编号单线推进。原 V5 和 BV5 记录保留，已有 GA 现场要求及正式版确认规则不变。

[OpenSpec](../openspec/changes/enable-bot-autonomous-execution/proposal.md) · [任务进度](../openspec/changes/enable-bot-autonomous-execution/tasks.md) · [架构与复用](63-my-bot-architecture.md#bt) · [技术方案及验收单](135-bot-autonomous-execution.md)

| 工单 | 目标 | 进入下一步的依据 |
| --- | --- | --- |
| [BT-01](135-bot-autonomous-execution.md#bt-01) | 更新 Bot 架构、OpenSpec 和接口契约 | 规范、契约与十二项验收对齐 |
| [BT-02](135-bot-autonomous-execution.md#bt-02) | 任务目标授权与执行上下文重构 | 明确多项一次委派，每项授权有来源 |
| [BT-03](135-bot-autonomous-execution.md#bt-03) | Worktree 自动创建、复用和回收 | 可写前已隔离，同项能续办 |
| [BT-04](135-bot-autonomous-execution.md#bt-04) | Codex 原生自主执行能力 | Codex 子会话可读仓、编辑和验证 |
| [BT-05](135-bot-autonomous-execution.md#bt-05) | 解除材料分析、单文件和固定测试限制 | 真实多文件任务与证据贯通 |
| [BT-06](135-bot-autonomous-execution.md#bt-06) | Git 交付目标与项目默认偏好 | 授权、最终内容与分步 Git 回执一致 |
| [BT-07](135-bot-autonomous-execution.md#bt-07) | 执行证据采集、自动唤醒与智能验收 | Codex 闭环与一次有效汇总 |
| [BT-08](135-bot-autonomous-execution.md#bt-08) | OpenCode 原生自主执行及双版本权限适配 | 两代有效策略分别核对 |
| [BT-09](135-bot-autonomous-execution.md#bt-09) | DSH 原生自主执行 | 独立配置及原任务续接可核实 |
| [BT-10](135-bot-autonomous-execution.md#bt-10) | Antigravity、ZCode 分能力原生执行适配 | 两款独立能力矩阵，缺口明确 |
| [BT-11](135-bot-autonomous-execution.md#bt-11) | Bot 对话交互简化与工作台联动 | 对话、待处理、工作台同一事实 |
| [BT-12](135-bot-autonomous-execution.md#bt-12) | 多 Agent 并发任务整体验收 | 多执行者联验及现场证据清单 |
| BT-12.1 | 保持授权说明和派发按钮完整可见 | 明暗外观下滚至末项，核对说明、任务分支和按钮无重叠 |

BT-07 先验证一款执行者完整链路。BT-08 至 10 分别扩展适配器，沿用同一授权和验收机制。未获现场证据的能力明确列为待验证，不能按五款全部通过发布。BT-12 统计实际执行、打扰与交付，区分未验证外部服务。

## 既有交付记录

[PERF-03–07 · 续聊性能](134-live-chat-latency.md)　Windows 0.6.0.144 合版。已完成 PERF-03 计时、04 连接复用、05 增量核对、06 缓存与预连接、07 消息推送与复测。

[SB-01 · 侧边栏 V3](133-sidebar-v3.md)　Windows 0.6.0.143 单线交付。先更新规范，再统一导航与原地展开，最后验证紧凑模式、检索、待办、状态保持和原型对照。

<a id="boards-v3"></a>

## 工作台 V3 · 本端会话状态与集中处理

[工作台 V3](131-workbench-delivery.md) · [卡片列表](132-board-gallery.md) · [WB-12 同步会话默认空闲](130-board-status.md) · Windows 0.6.0.142

[OpenSpec](../openspec/changes/add-session-workbench/proposal.md) · [任务勾选表](../openspec/changes/add-session-workbench/tasks.md) · [原型验收地图](129-workbench-v3.md)

从 SYNC-07 和 PERF-02 交付基线向前增量开发。按下表单线推进，统一台面内的本地状态和会话导航。保留原有发布和 GA 现场验收条件。

| 顺序 | 交付范围 | 完成条件 |
|---|---|---|
| WB-01 | 台面持久化与身份 | SQLite 增量迁移与备份恢复，跨台面关联同一逻辑会话，索引绑定后不重复，Mock 与真实隔离 |
| WB-02 | 五款本端执行投影 | 复用执行、请求和回执，支持轻量差量。核对 Codex、OpenCode 双路径、DSH、agy、ZCode 的同轮归属及真实等待能力 |
| WB-03 | 台面入口与管理 | 侧栏、建台面、改名、跨项目关联、列表、解除和删除。不改变原会话和订阅 |
| WB-04 | 自适应画布 | 6、12、30、60 个会话逐步追加，图例、缩放、手选视图、智能聚合、下钻和明暗主题符合 V3 |
| WB-05 | 集中处理与返回 | 原会话答复、等待回执和原位返回。验证 15 → 14 条等待，跨台面解除后当前台面余 13 条，全局不会因此减一 |
| WB-05.1 | [台面卡片列表](132-board-gallery.md) | 侧栏单入口，汇总各台面状态，卡片进入详情，返回时保留位置。删除后停留在列表 |
| WB-11 | 统一工作台状态来源 | 状态取自本地执行记录和索引。保留台面关联、同步与续聊。验证 60 会话更新、2K 双主题、原会话答复与返回 |
| WB-12 | 同步会话默认空闲 | 关联与打开保持空闲，在 Argus 发起任务后原卡片更新进度和结果。空闲只计入总数与其他 |

**阶段出口**　工作台沿用已接入的 Agent 和项目同步。仅同步索引时显示「空闲」，点击会话后使用既有绑定与续聊流程。

## 已有交付与计划记录

[PERF-02](128-long-chat-input.md)　Windows 0.6.0.137 · 消除输入触发的整页样式重算。

[PERF-01](128-long-chat-input.md)　Windows 0.6.0.136 · 普通与 Bot 长会话输入优化。

[SYNC-01 至 SYNC-07 · 项目同步](127-project-subscriptions.md)　按 01 → 07 连续交付，合发 Windows 0.6.0.135 体验版。

[FIX-48](125-project-sync.md)　0.6.0.134 合并 #37–38、#40–57。#39 [签名申请准备](126-signing-preparation.md)单独跟踪。

[BV5-17](124-bot-markdown.md)　Windows 0.6.0.133 统一 Bot 对话 Markdown、原文复制与带来源的主控总结。

[FIX-36](123-bot-analysis.md)　Windows 0.6.0.132 分离批次规划和当前单项分析，回执待核对时保留来源并唤醒汇总。

[FIX-35](122-global-menus.md)　Windows 0.6.0.131 统一全局下拉定位、同组按钮布局和嵌套菜单键盘交互。

**历史增量**　[我的 Bot 内置 MCP 与自主编排 · BV5-10 至 BV5-16](#bot-mcp-plan) · [Windows .124–.130 证据与 GA-03 现场项](121-bot-mcp-delivery.md)。

[FIX-34](https://github.com/tppioneer/Argus/issues/34)　Windows 0.6.0.112 将项目菜单项简化为「编辑」，保留「重新编辑工作区域」弹窗标题和编辑流程。

[FIX-31](116-workbench-controls.md)　合并 #31–#33，完成交互与主机修订，合并交付 Windows 0.6.0.111 体验版。

[AG-25 至 AG-27](115-session-models.md)　依次完成 AG-25 能力契约、AG-26 DSH、AG-27 ZCode，合并为 Windows 0.6.0.110 体验版。

[FIX-20 工作台修订](114-workbench.md)　#20–#30 共用一个体验版，涵盖目录更换、原线程选模及阅读交互。

[AG-24 自动接入](113-agent-setup.md)　AG-23 后单独发布，验证配置复用、账号状态、模型与重试。

[AG-18–23 原生会话](112-native-history.md)　按 AG-18 公共层 → AG-19 Codex → AG-20 OpenCode → AG-21 ZCode → AG-22 DSH → AG-23 Antigravity 依次交付。每项单独推送体验版，实机验收另记。

[AG-14–17 设计与验收](110-agent-experience.md)　依次交付 AG-14 公共命令发现和启动、AG-15 模型发现、AG-16 设置与目录、AG-17 独立轮询及 Bot 联动。各项单独发布 Windows 体验版。

**当前 Codex 会话负责下列在排需求。** 从设计、编码、联调、回归到整理交付，按下表顺序连续完成。每次只推进一个工单，工单包含对应测试和文档维护。完成一个增量后记录提交、验收证据、遗留问题与下一项，缺陷优先在当批修复。

目标为 Windows 上使用 Go + Wails v3 + React + TypeScript 的桌面工作台。V0.1.0-mock 使用真实 SQLite 保存配置及模拟工作区，执行能力由模拟数据驱动，持续显示 Mock 标识。禁止启动真实 Codex、执行项目命令、读写用户仓库或创建实际报告文件。真实服务接入另立版本。

**测试约束**　单元测试仅覆盖主流程，禁止编写或执行边界场景单元测试。以下异常与交互分支用于产品行为说明和界面验收，不能据此扩充边界单测。

T01–T22 已提供模拟主流程和 [31 条逐项验收记录](15-acceptance.md)。[I1 窗口和恢复](11-mock-acceptance.md)、[I2 决定](12-decisions.md)、[结果](13-results.md)与[实拍](14-desktop-journey.md)可按步骤复现。尚未演练的条件保持开放。真实 Codex 只读对话进度见下文。

## 当前工作范围

**已推进到 V1.0 的 GA-02。** V0.1 的 LIVE-05 至 LIVE-08 已交付，用户已确认 [MOCK-UI](69-mock-ui.md)。[V0.2–V0.5 的 12 个工单和联验记录](82-task-integration.md)覆盖独立工作区内的本机 Agent、任务编排和 Git 交付。模型使用本机响应服务验证，企业 MR 与业务 MCP 仍需现场环境。V0.6 至 V0.9 已实现多执行者接入与混合派发，详见 [OpenSpec 提案](../openspec/changes/expand-agent-adapters/proposal.md)和[分期任务](../openspec/changes/expand-agent-adapters/tasks.md)。[AG-04](91-agent-programs.md) 至 [AG-10 实现与联验](97-mixed-execution.md)已交付。[Windows 工作树和 ZCode 进程复核](98-native-checkout.md)记录后续修订。Antigravity 登录后联验、ZCode 独立发行包及真实模型仍未验收。V0.9.1 的三项修复已交付，V1.0 的 [GA-01 本机目录与搜索](102-live-catalog.md)已实现。[GA-02 安装版与便携版数据升级](103-profile-upgrade.md)已实现。GA-03 及用户实机联验待完成。

已有实现按 [viewshot-v2](06-baseline.md#interaction-v2) 回溯。Bot 新增开发以 [V5](06-baseline.md#bot-v5-baseline) 为准。Windows 文件版本与产品里程碑分别计数。旧版本的 Mock 记录保留，测试结果按来源区分。

<a id="bot-v5-plan"></a>
## 我的 Bot V5 · 计划增量

BV5-01 至 BV5-08 已进入 Windows 0.6.0.113–122 体验版序列，按[实施记录](118-bot-v5-delivery.md)和[逐图结果及 GA-03 现场项](119-bot-v5-acceptance.md)验收。V5 是原型编号，不改变 V0.2–V0.9、GA-01、GA-02 的交付记录。正式版仍需用户确认。

[六条需求](01-requirements.md#bot-v5-requirements) · [复用与重构](63-my-bot-architecture.md#bot-v5) · [OpenSpec 清单](../openspec/changes/refactor-bot-conversations/tasks.md) · [逐图验收](117-bot-v5-review.md)

| 顺序 | 前置 | 工作范围 | 出口证据 |
| --- | --- | --- | --- |
| BV5-01 角色隔离 | V5 基准 | Go 固定角色、主控能力白名单、隔离启动、限制旧入口；创建页和权限说明 | A11 角色部分，启动策略与能力证明。不能证明隔离的产品不作主控 |
| BV5-02 对话账本 | 01 | 兼容迁移、持久对话与引用、首页、单输入框、历史与项目任务只读投影 | A01、A02 的数据与恢复部分，旧 ID 与快照可追 |
| BV5-03 意图与计划 | 02 | 结构化分流、澄清、按来源拆合与按集合确认，生成受限意图 | A03、A04 的规划部分。讨论零执行，三项仅分析，两项暂缓 |
| BV5-04 委派与核实 | 03 | 独立身份、名额预占、跨批就绪次序、指定执行者等待、角色与回执校验、状态卡 | A11–A14，单项与并发均有独立绑定。能力与分配凭据齐全才开放只读执行 |
| BV5-05 补充与决定 | 04 | 同范围上下文投递、子会话回交、业务答复、跨对话同步 | A01、A04–A06，接收有据，一次消费，权限不变 |
| BV5-06 唤醒与汇总 | 05 | 事务通知、合并唤醒、待机释放、活动与汇总、恢复核对 | A07、A08。完整只读轨迹与重开记录，主控不长期占用模型 |
| BV5-07 修改与交付 | 06 | 逐项许可、工作树与差异、分项和集成证据、分支交付、追加隔离 | A09、A10，改两项只交付一项，新增任务仍只读。外部 MR 单列 |
| BV5-08 整体复验 | 07 | Windows 与 Mock 同一组件逐图核对，备份升级、角色、证据、恢复及普通会话复验 | A01–A14、V5 图 01–25 全量记录；实机和服务缺口转 GA-03 明列，不能记作通过 |
| BV5-09 实测修复 | 08 | [主控流式回复、对话确认与真实委派](120-bot-conversation-dispatch.md) | A15，首段可见、一次定稿、独立子执行和回执 |

每项同步设计、接口类型与正常主流程证据。前置能力未就绪时只读展示，不回退到通用主控执行。沿用 REL-01/02，正式开发的 Windows 工单逐项发布体验版，不向 main 提交安装包。GA-03 最终复验继续覆盖原有发布范围及 V5，新设计不能抵扣现场结论。

<a id="bot-mcp-plan"></a>
## 我的 Bot · 内置 MCP 与自主编排

**已进入 Windows 体验版联验。** [0.6.0.123](120-bot-conversation-dispatch.md) 的口令分流由主控工具选择接替，保留 Go 事实回执。下列工单在其基础上连续推进，沿用 V5 视觉基准与 R1–R6，补足主控自主判断、真实工具调用和智能汇总。原阶段与交付记录不变，未完成的 GA-03 现场项继续保留。

[架构](63-my-bot-architecture.md#bot-mcp) · [工具契约](05-contract.md#bot-mcp-port) · [OpenSpec 任务](../openspec/changes/add-bot-mcp-orchestration/tasks.md) · [验收 A16–A24](../openspec/changes/add-bot-mcp-orchestration/specs/bot-mcp-orchestration/spec.md)

| 工单 | 前置 | 交付目标 | 进入下一项的证据 |
| --- | --- | --- | --- |
| BV5-10 内置 MCP 与主控隔离 | 09 | 本机 Codex 能力核验，Go 内置端点、短期身份、查询工具 | A16。Windows 真实 CLI 完成工具发现和查询，核对启动前隔离、实际清单与回收。不能证明隔离时不开放自动编排 |
| BV5-11 自然表达与可见分工 | 10 | 讨论、查询、澄清和分工由主控选工具，保留流式回复，卡片定位当前选择 | A17、A18。用户换措辞可生成真实方案，跨对话引用不新建执行 |
| BV5-12 文字和按钮统一派发 | 11 | 注册 dispatch_tasks，复用授权、依赖、并发名额与独立会话，撤下固定口令触发路径 | A19、A20。自由表达及按钮均按所选三项派发、暂缓两项，单项只读独立执行，有命令、会话及回执对应关系 |
| BV5-13 续接与授权 | 12 | continue_task、request_approval，原任务补充、主控回交与共用决定 | A21。原线程接收可查，业务答复和工程许可分离，沿用 A05、A06、A09、A10 |
| BV5-14 事件订阅与唤醒 | 13 | wait_for_tasks、持久事件消费、会话串行、资源释放和后台恢复 | A22、A23 事件部分。等待期可追加、无模型轮询，切页不影响调度与收齐，恢复不重发 |
| BV5-15 有依据的智能汇总 | 14 | 只读总结回合、证据引用、分歧与缺口、事实卡保留 | A23、A24。可从汇总回到独立回执，同一结果集只定稿一次，后续行动另行授权 |
| BV5-16 主流程联验 | 15 | 复查六约束、V5 共用 UI、历史升级与普通会话，整理 GA-03 现场清单 | A01–A24。区别 Mock、受控响应、Windows 原生工具调用和在线模型，记录版本、证据与剩余项 |

实现时逐项同步 OpenSpec、设计、类型、主流程证据和 Windows 体验版。BV5-10 先跑通真实 MCP 协议，不能仅用直接调用 Go 方法替代。受控响应可证明工具链与状态变更。自然语言理解另需在线模型使用未预置说法复验，不能以固定脚本或截图判定。缺少现场条件时标为待验并交 GA-03。仅编写与运行主流程单测，护栏默认关闭，不开展护栏场景测试。本轮文档不改客户端版本、不触发体验版发布。

## V0.1 和早期模拟验收记录

[LIVE-05 项目工作台](65-live-workbench.md)及 [LIVE-06 真实提问](66-live-decisions.md)已交付。[LIVE-07 受控修改](67-controlled-edits.md)已交付。[LIVE-08 结果与恢复](68-execution-receipts.md)已交付。

[AG-11 安装引导](105-agent-install.md)扩展原有 [R04](62-install-prompt.md)，覆盖五款产品，复制与安装分开。

| 范围 | 可复核的交付 | 正式验收依赖 |
| --- | --- | --- |
| T01–T22 | [31 项 Mock 验收](15-acceptance.md#当前验收结论)已通过，29 项有交互记录，R12-A、R12-B 由产品负责人手动确认 | 已接入 [R01 独立进程对话](59-codex-live.md)、[R02 本机能力适配](60-agent-capabilities.md) 和 [R03 只读会话 MCP 隔离](61-codex-mcp-isolation.md)，用户已在本机确认 Codex 可连接并成功收发消息。该反馈只覆盖文本对话，不代表审批、真实修改或完整 V0.1 已通过 |
| V0.2 | [Bot 设计与分期](63-my-bot-architecture.md)，旧 [B01](16-bot.md) 仅作模拟记录 | V0.1 与 [Mock 客户端](#mock-ui-review) 已交付，用户已确认，BOT-01 至 BOT-04 已交付本地串行主流程 |
| V0.3 | [双模型池](42-agent-pools.md)、[分配](43-session-allocation.md)、[独立工作树](44-session-worktree.md)、[通知](31-focus.md) | 按 Bot 并发、429 记录、并发目录和恢复 |
| V0.4 | [历史索引](29-history-preview.md)、[交接](45-session-handoff.md)、[交接记录](46-handoff-history.md)、[额度](47-plan-pause.md)、[回收](48-cleanup-review.md)、[归档](49-archive-reader.md) | 第二种实际执行者、原生历史和真实仓库 |
| V0.5 | [快捷提交](50-quick-submit.md)、[链接](51-chat-links.md)、[富文本](52-rich-results.md)、[设置中心](53-settings-center.md) | 真实外部程序、消息投递及执行反馈 |
| V1.0 | [项目与搜索](54-project-catalog.md)、[会话整理](55-session-menu.md)、[安装升级和备份恢复](56-upgrade-profile.md)、[启动提示](58-startup-recovery.md) | 真实多项目数据与失败后的恢复。当前仅核对正常升级与还原 |

Windows 客户端默认进入 Mock，用户可选择真实 Codex。以上按已实现范围记账，未发布正式 V1.0。两项 Windows 手动验收已完成。当前实现及外部依赖见[真实交付索引](#真实交付索引)。

## 节奏与范围

排期按可运行成果切分。每个增量结束，依据实际完成的范围和新发现的依赖复估剩余工作。以下版本是计划标识，未发布的增量不创建标签。

| 迭代 | 版本标识 | 工单 | 交付主题 | 结束条件 |
| --- | --- | --- | --- | --- |
| I0 | V0.1.0-mock.0 | 设计准备 | [需求](01-requirements.md)、[软件设计](03-architecture.md)、[前端设计](04-frontend.md)、[契约与 Mock](05-contract.md)、[SQLite 服务](07-storage.md) | 契约用例和示例可重放，标明待实现的界面 |
| I1 | V0.1.0-mock.1 | T01–T06 | 工作台、连接、项目和会话 | 从空工作台进入已选项目的固定模型新会话，可恢复已有会话 |
| I1 | V0.1.0-mock.2 | T07–T11 | 流式对话、停止、待处理与恢复 | A 提问时 B 能继续输入。重连后 A 的答案只生效一次 |
| I2 | V0.1.0-mock.3 | T12–T18 | 报告、审批、原会话修改、命令许可 | 批准前无模拟变更，批准后验证命令仍需单独决定 |
| I2 | V0.1.0-mock.4 | T19–T22 | 差异、测试、代码预览、交付回归 | 核对 R01–R12 的 31 项验收案例，记录可复现证据 |

I0 已提供状态机、命令处理与 Go 存储服务。T01–T22 只计入后续工作台实现、契约消费和集成验证。界面工单从应用入口装配依赖，不能把整套原型、演练入口或截图带入产品。

## I1　从项目进入一次可恢复的对话

覆盖 R01–R06，以及 R11、R12 的基础能力。参考 [design-v0.0.1](https://github.com/tppioneer/Argus/tree/design-v0.0.1) 的 01、02、06、07A、09、09A、20、21、22 等局部，逐图范围见[画面归属](screen-map.md)。

| 顺序与工单 | 需求 | 增量 | 前置 | 交付与验收 |
| --- | --- | --- | --- | --- |
| T01 工作台外壳 | R12 | mock.1 | I0 | 搭建标题栏、项目区、对话区与待处理入口。显示 Mock 标识，窄窗口内保留输入和主要操作。 |
| T02 装配同步器 | R11、R12 | mock.1 | T01 | 装配 Wails 窗口与 LocalData 绑定，调用 openWorkspace、createSync。恢复主题、侧栏和最近定位。退出关闭数据库。 |
| T03 项目状态与导航 | R01、R02 | mock.1 | T02 | 将连接状态和项目列表映射到视图。同一目录重复打开只更新最近顺序。失效路径不改变活动项目。 |
| T04 接入与项目选择 | R01、R02 | mock.1 | T03 | 展示 Codex 检测、连接、失败及重试，引导打开项目并从最近列表重新进入。取消选择保留原项目。 |
| T05 会话列表与恢复 | R03、R04、R11 | mock.1 | T04 | 按项目筛选自建会话。恢复消息和未决项，切换时保留窗口内的草稿，不重新发送。取消新建不保留空记录。 |
| T06 统一新建与项目会话 | R03、R04 | mock.1 | T05 | 各新建入口保留当前项目，只开放单 Codex、固定模型。分支与默认权限只读。未连接时保留输入并禁止发送。 |
| T07 消息与运行状态 | R05、R11 | mock.2 | T06 | 接入同步器，将分片归入原会话与原轮次。停止后迟到事件无效，失败后可主动重试。 |
| T08 待处理与决定状态 | R06、R11 | mock.2 | T07 | 从快照派生待处理。仅挂起发问会话，按 RequestRef 防重复，选择不等于确认。 |
| T09 对话与待处理 | R05、R06、R12 | mock.2 | T08 | 展示流式回复、停止、失败与重试。当前问题就地单选，后台问题进待处理。Enter 发送，Shift + Enter 换行，输入法选词不误发。 |
| T10 界面验收 | R01–R06、R12 | mock.2 | T09 | 用键盘走完连接、新建、停止、重试、回答和切回会话，记录不同窗口下的截图和焦点恢复结果。 |
| T11 恢复验收 | R03、R05、R06、R11 | mock.2 | T10 | 从 SQLite 重开应用，核对 UI 偏好、最近项目和原会话。记录答复去向与待处理数。 |

**I1 验收**　在独立的本地样例中复现以下流程，保留关键截图与事件记录。

1. 从未连接状态进入项目，确认不能误发。连接模拟 Codex，重新打开同一项目，最近列表只保留一项。新建单 Agent 会话，检查项目与固定模型。
2. 在项目甲发起 GitHub 登录分析，收到同邮箱处理问题。选中答案但不确认，切到项目乙继续对话。乙可停止、重试，甲的原请求仍在待处理。
3. 从本地 SQLite 恢复，回到甲确认答案。甲仅续接一次，乙无这条答案。再次投递相同事件，消息数不变。项目、会话或请求串线时，先修复再接入 I2 的审批流程。

## I2　从报告审批到验证结果

覆盖 R07–R10，完成 R11、R12 的综合验收。命令与变更参考 20、21、22、23、25、C17、C18、C20，报告与版本确认参考 44、48–50、56、57、57A、58、F08–F11 的相关区域。首版直接在当前会话完成审批。

| 顺序与工单 | 需求 | 增量 | 前置 | 交付与验收 |
| --- | --- | --- | --- | --- |
| T12 恢复未决操作 | R11 | mock.3 | T11 | 将操作锁与同步游标接入工作台。断线后结果未知的动作显示待核实，禁止自动重发批准、命令或修复。 |
| T13 报告与模拟路径 | R08、R09 | mock.3 | T12 | 以快照中的项目、会话、版本和基线展示报告数据。路径错误不影响阅读。报告生成失败不能进入审批。 |
| T14 报告预览 | R08、R12 | mock.3 | T13 | 展示 Markdown 内容、来源、版本、基线和模拟路径。复制只返回展示的路径字符串，不能提示真实文件已保存。 |
| T15 原会话续改 | R09、R11 | mock.3 | T14 | 构建当前方案的审批命令。版本与基线需匹配，拒绝不修改，批准仅续接原会话一次。不得自动许可验证。 |
| T16 核对与决定 | R09、R12 | mock.3 | T15 | 分别提供批准和拒绝。版本或基线改变时提示重新核对，旧操作失效。批准后仍需单独处理命令请求。 |
| T17 命令请求状态 | R07、R11 | mock.3 | T16 | 接入已有命令请求。目录、命令或修订发生变化时清空旧选择。拒绝验证后保留模拟变更。 |
| T18 单次命令授权 | R07、R12 | mock.3 | T17 | 显示命令、目录、用途与单次允许、拒绝。待处理和会话使用同一决定，未选择时保持等待。 |
| T19 结果与历史定位 | R07、R10、R11 | mock.4 | T18 | 按修复轮次、报告和版本选择本次或历史变更。测试状态区分未运行、失败、通过。 |
| T20 只读结果区 | R10、R12 | mock.4 | T19 | 并列呈现文件差异、测试结果与会话代码。支持行号和语言高亮，区分通过、失败、未运行。仅显示契约提供的内容。 |
| T21 Windows 交互验收 | R01–R12 | mock.4 | T20 | 检查窗口、键盘、草稿和待处理回跳。提交主流程与拒绝路径截图、复现步骤和未决缺陷。 |
| T22 交付回归 | R01–R12 | mock.4 | T21 | 在干净工作区运行契约、前端交互与视觉检查。保留截图和复现记录，核对所有验收案例，单列未实机验证项。 |

**I2 验收**　对同一演示问题分别走完以下分支。每次使用单独的本地样例，记录项目、原会话、方案版本、基线、请求标识与事件次数。

| 场景 | 通过标准 |
| --- | --- |
| 原会话修复 | 只读分析生成 Markdown，复制所得为模拟路径。批准对应版本后原会话追加一次修复。单独允许验证命令，变更、代码和测试输出归属同一轮修复。 |
| 两类拒绝 | 拒绝方案，无修复、无验证命令。另一次批准方案再拒绝命令，变更保留，测试显示「未运行」。命令执行失败的样例单独显示「失败」。 |
| 旧批准与重复确认 | 分别改变方案版本和基线，旧决定均失效。再次核对新方案后才能批准。双击或重放批准事件只产生一次修复。 |
| 断线与恢复 | 在问题、审批、命令等待及确认后结果未知时分别模拟断线。重开后读取本地记录，已处理项不复活，未决项仍回到原会话，状态未明确前不自动执行。 |
| Windows 与键盘 | 在 1000 × 600、1280 × 720、1340 × 836 核对可见操作和滚动。检查输入法、换行、焦点与草稿。发送键不能代替批准。记录宿主、缩放和截图，浏览器模拟与 Windows 实机结果分列。 |

**交付判定**　R01–R12 对应场景、前端演示和复现材料一起交付。串会话、重复执行、过期授权仍有效、测试状态误报或模拟状态被误认为真实结果，任一项未解决都保留为阻塞缺陷。SQLite 已用于本地偏好与样例恢复。真实 Agent 线程恢复、仓库只读保证和实际命令执行仍待下一阶段验证。

## 风险与复估

| 风险信号 | 处理方法 |
| --- | --- |
| 组件与契约理解不一致 | 用最小事件序列复现，先修订契约与样例，再联调界面。保留请求标识和事件游标。 |
| 缩放、输入法或短窗口导致误操作 | 优先保证操作区可见、内容独立滚动和显式确认。实机未测部分单列。 |
| 当前增量出现额外依赖 | 优先完成端到端路径，将延后功能留在对应版本。不能为赶进度删除隔离、恢复和验收。 |
| 模拟行为与真实 Codex 能力有差异 | 将待核对的协议、权限和恢复能力记录到真实接入复估中，保留 Mock 验收结果与实际结果的区别。 |

<a id="release-gates"></a>
## 后续里程碑

T22 在 [Windows WebView2](https://github.com/tppioneer/Argus/actions/runs/50656279704) 完成模拟流程，9 次打开、8 次重开，工作流生成 46 张截图。[B01 到 M02 的交互预览](22-mock-delivery.md)覆盖后续各版本可在 Mock 验证的部分。R01 已开放 Codex 只读文本会话，未开放写入、工具执行和审批。后续依赖和验收以本节更新后的表格为准。


### 原型复核与验收归属

Bot 增量优先查 [V5 对照表](117-bot-v5-review.md)。其他范围开工前按[交互差异与分期验收](64-viewshot-v2-review.md)核对最新 viewshot-v2。每次只推进当前工单。下列 UI 编号用于定位验收要求，版本顺序保持不变。

| 工单 | 随工单核对 |
| --- | --- |
| LIVE-05 | UI-01 和公共滚动条，真实工作台布局、草稿、输入与项目归属 |
| LIVE-06 | UI-02 和公共决定区，首次提问无预选，有效作答后才可确认，按原请求回到原位置并恢复选区 |
| LIVE-07、LIVE-08 | UI-03、UI-04 的命令、方案修改与审查，随后从重启和回执复核前述流程 |
| BOT-01 至 BOT-04 | UI-05 至 UI-08，覆盖项目范围、六单拆分、输入与决定。BOT-02 核对 UI-06 的授权范围展示，BOT-03、BOT-04 核对 UI-12 的独立追加与逐项许可 |
| SCH-01 至 SCH-03 | UI-09 至 UI-15，覆盖模型负载、名额、工作树、中断和专注。SCH-02 按 UI-12 复核补位时不继承交付授权 |
| AG-01 至 AG-03 | UI-16 至 UI-18。外部只读来源 UI-19 仍受适配器和授权条件约束 |
| GIT-01、GIT-02 | UI-20 至 UI-24，覆盖设置与模型目录、代码预览、会话与批次交付。GIT-02 联验 UI-06、UI-12、UI-24，按明确范围交付，分批返回不自动扩选或提级 |
| GA-01 至 GA-03 | UI-25，再复核迁移前后的已交付交互与证据 |
| 独立专项 | UI-26 团队协作，UI-27 并行对比，均不作为 V0.1 完成条件 |

### V0.1 继续顺序

沿用真实接入路径。先验收当前项，再切到下一项。R01–R04 已提供独立进程、动态能力、MCP 隔离和安装文案。以下使用 LIVE 编号，避免与旧需求号、Mock 工单混淆。

| 顺序 | 工作与预留 | 升级条件 |
| --- | --- | --- |
| [LIVE-05 已交付](65-live-workbench.md) | 把真实只读对话接回工作台，统一项目来源、输入、队列和历史。沿用独立进程，给命令、会话、执行和原生轮次独立身份 | 用户可从项目发新消息、引导、排队、停止及重开续聊，保留草稿、选区与来源，核对各面板滚动，不依赖 Bot |
| [LIVE-06 已交付](66-live-decisions.md) | 统一执行状态和提问，输入框上方与待处理共享 requestId。记录版本化决定和一次性回执 | 确认仅回到原请求，处理一项不影响其他会话，重启不复答 |
| [LIVE-07 已交付](67-controlled-edits.md) | 仅分析直接出结论。修改前核对方案、基线和范围，命令逐项授权。建立受控写入与停止能力 | 在获准项目上完成一次从方案到变更、测试及证据回传的正常流程。缺少权限或协议时保持只读 |
| [LIVE-08 已交付](68-execution-receipts.md) | 持久化结果、证据引用和消费游标，核对恢复、未明操作与 Windows 交付 | 无 taskId 的独立会话可独立完成，重启后证据可读且不重发。具备重放和去重的执行、决定及结果接口 |

<a id="mock-ui-review"></a>
### MOCK-UI · V0.2 开发前的客户端整体验收

**客户端、用户体验均通过**　[0.6.0.42 安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.42/Argus-Setup-Windows-x64.zip)与[实拍、结果和待办](69-mock-ui.md)已交付。已允许开始 BOT-01。沿用现有分期，用模拟数据串联后续交互，持续标明 Mock，不启动真实 Agent、不访问用户仓库、不执行真实 Git 操作。

1. **交付体验版**　提供含安装程序的 Windows x64 下载包，记录下载链接、版本、构建提交、SHA-256、安装步骤与进入 Mock 示例的路径。
2. **连贯体验**　从普通会话提问转到待处理并返回，检查草稿、滚动和选区恢复，再走设置、归档、Bot 示例拆单、执行中追加和分支交付预览。按[验收表](64-viewshot-v2-review.md#逐项验收)核对 UI-02、UI-06、UI-12、UI-24，分别演练自动交付授权和仅提交单条分支后重开清单。
3. **验收记录**　随安装包提供操作步骤、关键截图、通过项及待办归属。分别记录客户端验收结果与用户体验反馈，交付后暂停，用户明确体验确认前不启动 BOT-01。影响体验主流程的问题修复后复验，其余归入原工单。历史截图和旧安装包不能代替本次验收，Mock 通过不抵扣真实服务验收。

### 版本依赖与交付责任

| 版本 | 进入条件 | 分期工作 | 完成证据 |
| --- | --- | --- | --- |
| V0.1.0 | 31 条 Mock 已通过，真实 CLI 和本地响应服务完成受控闭环 | [LIVE-05 至 LIVE-08](68-execution-receipts.md) 已交付，外部模型质量另验 | Windows 完整处理一次真实问题，写入和命令可追溯，未授权时无执行，重启不重复操作 |
| V0.2 | V0.1 的项目身份、执行、决定、回执与恢复可复用，已交付体验安装包并完成 [MOCK-UI](#mock-ui-review)，用户已明确体验确认 | BOT-01 创建、示例与上下文。BOT-02 只读计划、修订及拆合。BOT-03 串行派发、暂停、追加与结果。BOT-04 决定与授权核对 | B01–B04、44A、52–61 的串行范围。六单拆合可解释，跨对话查同项目，主控可继续聊天。无专属写入条件时不派发修改 |
| V0.3 | 任务账本可恢复，写入可核对 | SCH-01 共享模型选择与 Bot 名额。SCH-02 工作树、依赖、暂停与手动重试。SCH-03 专注与决定汇总 | B05–B09、50–53B。八单六任务、三名额自动补位，#1052 原分支重试，429 只记账，草稿与焦点恢复 |
| V0.4 | 单项执行与工作树归属稳定 | AG-01 第二 Agent 和历史索引。AG-02 交接及额度处理。AG-03 归档回收 | 同项目混排、历史折叠、精确交接，新执行者不继承旧许可。仅归档保留文件，清理单独核对 |
| V0.5 | 当前执行者、证据、变更和分支可复核 | GIT-01 富文本、代码预览、外部打开和统一设置。GIT-02 共享快捷提交与 Bot 分支清单、可选同步、推送与 MR | B10–B13。验证后按授权交付，逐分支回执，已完成步骤不重复，MR 留待人工合并。普通会话仍走悬浮球 |
| V0.6 | V0.5 执行、授权、交接和交付范围明确 | AG-04 共用能力探测、ACP 与交接目标。AG-05 OpenCode 升级 | 区分桌面和 CLI，旧线程继续会话，新会话分别核对文本、项目查阅、停止与恢复 |
| V0.7 | ACP 会话与回执可复用 | AG-06 DeepSeek Harness。AG-07 Google Antigravity CLI | 逐项验证官方入口、身份、工具许可、普通会话与只读 Bot 子任务 |
| V0.8 | 各执行者的授权边界可核对 | AG-08 ZCode 独立协议。AG-09 受控修改与测试 | 逐项验证交互、变更和命令证据，按实际能力开放执行 |
| V0.9 | 已开放的执行能力有单独验收记录 | AG-10 同项目多执行者联验 | 六单到八单、工作树隔离、单项重试、交接、重开与逐分支交付 |
| V1.0 | 以上真实路径有分期证据，Bot 增量按 [BV5-08](#bot-v5-plan) 核对 | GA-01 项目整理、搜索与会话管理。GA-02 本地迁移、备份恢复、Windows 安装升级。GA-03 端到端复验 | 升级后由单号找回原会话、决定、测试和交付记录，完整复查六单链路，分列 Mock、Windows 实机与真实服务结论 |

可选外部业务 MCP 的配置模型归 V0.2，实际只读来源接入在 V0.4 具备相应适配器、来源和授权后单独核对。未就绪时仍可手动输入。每个阶段复估下一项，不以原型截图抵扣真实工作。

以下专项独立排期，不计入上述版本容量。

| 专项 | 依赖 | 完成标准 |
| --- | --- | --- |
| 临时团队协作模式（独立于 Bot） | 复用 V0.4 多 Agent 接入、任务归属和分工记录 | 主控可追加要求并回收结果，提交请求只发往当前主控。 |
| 并行对比 | 隔离工作树和多 Agent 调度 | 同一基线独立执行，分路应答，展示差异与证据，由用户明确采纳。 |
| 企业安全护栏 | 企业另行明确部署策略和责任范围 | 形成独立的策略说明与交付范围。标准版沿用默认关闭配置。 |

### 真实交付索引

- V0.2 [创建](70-project-bots.md)、[规划](71-bot-planning.md)、[派发](72-bot-dispatch.md)、[决定](73-task-decisions.md)。
- V0.3 [调度](74-model-scheduling.md)、[隔离与重试](75-task-worktrees.md)、[专注](76-focus-decisions.md)。Windows 使用 SCH-03 修订版及以后版本。
- V0.4 [第二执行者与本地历史](77-agent-history.md)、[交接](78-agent-handoff.md)、[回收](79-archive-recovery.md)。
- V0.5 [消息与设置](80-conversation-files.md)、[快捷提交和分支交付](81-git-delivery.md)。[自动交付上限与联验](83-delivery-scope.md)。真实企业 MR 与可选 MCP 依赖现场环境。已按 [V0.6 至 V0.9 适配设计](../openspec/changes/expand-agent-adapters/design.md)推进，V1.0 保留 GA-01 至 GA-03。

### V0.9.1 质量收口与 GA-01 顺序

已完成 [#9 预览与导出](99-live-report.md)、[#10 任务阅读体验](100-task-markdown.md)、[#11 分项和集成验证](101-scoped-verification.md)，并按 UI-25 实现 [GA-01](102-live-catalog.md)。用户可同步进行实机验证。GA-03 端到端复验仍开放，Bot 增量顺序见 [V5 计划](#bot-v5-plan)。

### GA-02 · 本地升级可靠性

沿用本机用户目录。覆盖安装和更换便携版程序采用相同的备份、事务迁移与快照恢复流程。验证正常迁移、同版本复开、从快照还原、卸载保留。暂缓设置中心手动备份恢复、定时任务、跨设备同步及云端备份。详见 [验收设计](103-profile-upgrade.md)。

### REL-01 · 工单交付

[GitHub Releases 发布规则](104-github-releases.md) 自 GA-02 的 .76 启用，沿用既有工单版本。后续工单在 Windows 验收通过后自动发布体验版。GA-03 的实机复验和正式版确认仍分别进行。

### AG-11 · 统一安装引导

[Windows .77](105-agent-install.md) 统一五款 Agent 的提示词、文档和命令复制。取代 R04 的固定安装目标，保留动态探测。GA-03 继续核对真实账号和端到端使用。

### REL-02 · 历史交付归档

[归档与恢复](106-release-archive.md)记录 release-archive、历史下载和 CI 升级样本。仓库维护不触发新客户端发布，原有工单自动发布规则继续生效。

### AG-12 · 设置一致性与 Codex CLI 发现

[Windows .78](107-settings-discovery.md) 统一真实和 Mock 的设置框架，修复菜单撑宽与底栏间距，补充独立安装、npm 和手动指定程序。GA-03 继续收集用户设备、账号与实际环境的使用结果。

### UI-RE · Windows 工作台还原

在 GA-03 最终验收前按 UI-RE-01 至 UI-RE-10 连续推进，逐项发布体验版。[范围与验收](108-ui-restoration.md)

### AG-13 · 本机 CLI 多版本选择

UI-RE-10 后交付 0.6.0.89。[公共发现与选择](109-agent-selection.md) 覆盖五款产品，不改变 GA 验收范围。

### AG-14 至 AG-17 交付索引

[Windows .90 到 .93 的实现与复核](110-agent-experience.md)覆盖安装发现、模型查询、接入与目录、产品轮询。产品代码按工单独立提交，Windows 体验版以各提交的 GitHub Actions 成功并生成 Pre-release 为准。受测 CLI 的型号数量不作为其他版本或账号的验收常量。

### 本机工作台修复
接 AG-17 按 [工作台 OpenSpec](../openspec/changes/restore-workbench-actions/tasks.md) 顺序交付 FIX-13（新建项目）和 FIX-12（消息附件、单 Agent 与侧栏整理），每单独立体验版。

### 首发与模型菜单
[直接首发 OpenSpec](../openspec/changes/direct-model-dispatch/tasks.md) 接 FIX-12，按 FIX-14、FIX-15 依次发布。首发交互以本轮工单为准，取代旧版任务预览和确认排队步骤。

### 原线程与历史
按 [Codex 历史 OpenSpec](../openspec/changes/reconcile-codex-history/tasks.md) 接 FIX-15，FIX-16 核对原线程状态，FIX-17 补全历史导入。

- FIX-18 · 在 #16 的被动核对之外，为用户主动选择的会话增加双端归档及恢复。按原 ID 核实结果，不自动同步旧归档，不扩大工作树清理范围。

- FIX-19 · 跨项目置顶、直接归档、项目编辑与项目草稿。保留 #12 会话菜单和 #18 同步范围，目录只读。

- [AG-18 · 0.6.0.102](112-native-history.md#交付记录)　统一原生历史关联与 SQLite 迁移

- [AG-19 · 0.6.0.103](112-native-history.md#交付记录)　Codex 原线程续聊及只读索引升级

- [AG-20 · 0.6.0.104](112-native-history.md#交付记录)　OpenCode 原生会话跨 CLI 与 ACP 续聊

- [AG-21 · 0.6.0.105](112-native-history.md#交付记录)　ZCode 独立 CLI 工作区快照与原生续聊

- [AG-22 · 0.6.0.106](112-native-history.md#交付记录)　DeepSeek Harness 原 ID 恢复与回放范围提示

- [AG-23 · 0.6.0.107](112-native-history.md#交付记录)　Antigravity 默认会话库与独立只读设置
