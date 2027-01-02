# Argus 软件设计 · V0.1.0-mock

<a id="bne"></a>
## BNE V2.1 · Bot 原生执行边界（.254 体验版）

[.254 实施范围、运行截图与验证记录](evidence/bne-254/README.md) · 本地回放、云端账号与企业实机分项记录。

[角色与事件生命周期](63-my-bot-architecture.md#bne) · [代码处置](173-bot-native-execution.md)

Live 在现有 Bot 调度与 Agent 适配器之间增加按角色的执行契约。宿主核对任务授权、有效通道、工作区租约与请求身份。适配器负责作用于本次会话的权限、MCP 与原生运行时。子 Agent 持有工程执行与交付责任。宿主仅维护工作区、记录事件和回查结果。复核回合消费已绑定的证据，不共享执行端权限。

切换以尝试为单位，保持单一写入方。普通会话的权限与 Git 入口、项目助手的只读能力、主控的协调 MCP 继续使用原职责。Mock 共用视图与状态语义，不启动原生进程。

## INPUT-11 · 输入框预测（.253）

焦点与可见性只控制已有预测的展示，不重发请求。首个取消原因在宿主锁内确定，随预测终态异步更新当日总计与路径分项。详见 [INPUT-11](172-prediction-background.md)。

## INPUT-09 · 输入框预测（.251）

Service 仅为已落库的普通会话完成事件生成一次性预测机会。全局最多一个在途预测，25 秒超时，另有短暂的原生回执及清理窗口。根据用户级配置和已授权的固定目标选择单一路径。Codex 复用同一安装的来源连接，按请求、线程与回合分发。其他来源按需启动独立 App Server。OpenCode ACP 使用隔离配置与内存库，用完退出。仅已识别的 OpenAI 兼容 Chat Completions 环境变量配置可直接调用，不跟随重定向，不改用其他服务重试。

## WIN-01 · Windows 会话与首次使用

[六项修复及验收](169-windows-quality.md) · [OpenSpec](../openspec/changes/repair-windows-conversations/design.md)。ACP 保持原有会话绑定与核对流程。以执行标识划定旧回复的重排范围，按位置事务写回。首次接入沿用 ScanAgent 和偏好服务。

<a id="bto"></a>
## BTO · 我的 Bot 任务编排与独立复核

复用 bot_wakes、任务修订、子线程和隔离测试。独立复核只生成带引用的结论，宿主负责状态、续办和交付。 见[技术方案与验收](167-bot-outcomes.md)和[OpenSpec](../openspec/changes/review-bot-outcomes/design.md)。

<a id="bex"></a>
## BEX · 执行配置与任务归属（.246）

沿用 Live Service、BotPort 和原批次调度器。主控身份固定，主控调用和任务各自持有模型快照。单项移交以 Task 为业务标识，以 Attempt 区分接手前后两次执行，收件、续办和汇总读取有效绑定。Mock 只模拟相同业务状态。见[Bot 架构](63-my-bot-architecture.md#bex)、[复用清单](../openspec/changes/unify-bot-execution/design.md)和[存储](07-storage.md#bex)。

## PERF-01 · Windows 进程与性能诊断

后台串行读取受管进程树与 Go 运行时指标，以创建时间校验归属，按 UTC 日和容量轮转本机白名单日志。见[设计与验收](162-windows-performance.md)。

<a id="baw"></a>
## BAW · 主动工作运行时（.245 体验版）

Windows Live 在现有 Go Service 内增加 Bot 级检查调度、范围核验和记忆分区。用户回合、定时检查、原任务回执、只读汇总分开处理。主控使用受限 MCP 读取与内置编排工具。子 Agent 通过已有任务、工作树和核验工具执行，Go 统一签发和结算。SQLite 只扩充事实与索引，不复制执行引擎。前端订阅同一投影，Mock 仅回放。普通会话、Bot 和项目助手共享输入区展示规范，分别提供可用动作。宿主管理空话题补建与能力驱动的子会话收纳。

[Bot 架构](63-my-bot-architecture.md#baw) · [数据与恢复](07-storage.md#baw) · [代码对照](162-bot-proactive-work.md) · [技术方案](../openspec/changes/bot-proactive-work/design.md)

## BEP · Bot 连续任务（.243 历史基线）

Live 宿主管理事件接收、归属和版本化动作，SQLite 在同一事务保存任务与兼容投影。任务事实、单次执行与外部等待分别跟踪。现有 Bot 调度、模型池、工作树、决定和只读汇总继续负责执行链。独立插件只负责采集，Wails 仅暴露受控视图和命令。详见[职责和恢复顺序](63-my-bot-architecture.md#bep)及[技术方案](../openspec/changes/bot-event-continuity/design.md)。

## BG-01 至 BG-05 · Bot 会话收纳

逻辑归属与实际执行项目分离。原生容器按 Bot 及环境复用，不参与授权。见[设计与验收](159-bot-native-groups.md)。

## PA-13 · 项目助手复核与历史知识

持久回执与实际工具读取校验分离，主动模式不在启动时调用模型。 见[技术方案](158-assistant-review.md)。

## PA-12 · 只读项目助手

复用隔离进程和内置 MCP，使用独立工具清单和单轮项目绑定。 见[设计与契约](157-project-context-agent.md)。本节优先于 PA-11 的旧检索策略。

## UI-08 · 桌面交互一致性

沿用 Wails 窗口状态和通道目录，复用会话展示组件。 见[交互与验收](156-desktop-consistency.md)。

## PA-11 · 项目助手 V4

宿主限定检索范围，单独复核模型、工作区及草稿修订。仅在用户确认后向原会话发送。 详见[架构与契约](155-assistant-evidence.md)和[验收](../openspec/changes/project-assistant-evidence/specs/project-assistant/spec.md)。

<a id="pa"></a>
## PA · 项目助手 V2.1（.222）

Live 宿主以实际项目为范围，使用独立回执消费者和本地投影。隔离分析器依据模式核对目标与回执，用户确认追加后，宿主核验来源、证据和允许动作，原会话执行者负责实际操作。工作台和待处理继续消费原事实。助手无工程工具，不创建批次、台面或影子 Bot。Mock 通过 ArgusPort 提供独立样本。

复用 AGX 目录、执行回执、决定及原线程校验。拆出模型候选、隔离启动、摘要核验和受控发送。批次订阅和 TaskMandate 保持原义。详见[复用与重构矩阵](154-project-assistant.md)、[Bot 边界](63-my-bot-architecture.md#pa)、[接口提案](05-contract.md#pa)和[开发计划](02-roadmap.md#pa)。

<a id="agx"></a>
## AGX · Agent 扩展架构（.217）

由启动注册表提供产品、通道和协议工厂，复用 Adapter、Catalog 和现有执行器。Live 服务保留状态、持久化、调度、授权与操作去重。按动作组合会话、模型、历史、权限、Bot 角色和扩展提供者，UI 只消费宿主描述。采用同模块编译期装配，逐项迁移，不更改既有数据键和用户授权。

[完整架构、迁移与回退](153-agent-extensibility.md) · [目录契约](05-contract.md#agx) · [分期](02-roadmap.md#agx)

## BS-05 至 BS-07 · Bot 模型与编排

主控和汇总共享 Bot 选模，执行池独立轮转并计入全局负载。材料分析缩小原生上下文。明确只读分工可复用原有派发入口在同一工具调用完成。 [设计与验收](../openspec/changes/bot-model-routing/design.md)

## BS-01 至 BS-04 · Bot 稳定性

主控使用回合内派发回执和持久化唤醒。宿主负责子任务归属及产品模型选择，探测按选定执行者收窄。 [设计与验收](../openspec/changes/bot-stability/design.md)


## FIX-92 · Windows .207 · 默认权限、目录注册与协议探测

普通新会话在宿主侧解析 `ProductModels.DefaultAccess`，显式传入 `native` 时仅覆盖本次会话；已有会话、续聊、Bot 任务与原端全局配置不受影响。Antigravity 从 `agy acp --help` 检测 `--dangerously-skip-permissions` 并仅对目标普通会话进程追加参数；ZCode 在隔离延迟会话上通过 `session/setMode` 与 `session/subscribe` 快照核验权限切换能力（含 4.2.1 与 4.2.4）。SQLite 升级至 v20 清理未使用的内部默认项目，新增 `UseDefaultProject` 按需注册。[技术设计](../openspec/changes/fix-92-101/design.md)

## Bot 工具授权 V3.1

V3.1 调整 EXT-14 的专用查询约束。外部工具按精确名称限制，工程操作由内置编排强制委派。用户选中的工具自身可能写入，提示词不提供只读保证。 [技术方案](../openspec/changes/bot-tool-grants/design.md) · [验收](../openspec/changes/bot-tool-grants/tasks.md)

## 对话输入 V1 · INPUT-01–08

执行者决定如何发现与发送。引用绑定工作区，原生动作不经过 Shell。 [实现与验证](149-conversation-input.md) · [设计](../openspec/changes/unify-conversation-input/design.md) · [验收](../openspec/changes/unify-conversation-input/tasks.md)

<a id="agent-tools"></a>
## 工具与技能 · 原生管理架构

[技术设计](../openspec/changes/manage-agent-tools/design.md) · [适配矩阵](145-agent-tools-review.md) · [接口](05-contract.md#agent-tools) · [数据](07-storage.md#agent-tools)

**单窗与宿主。** 复用[整窗设置导航](04-frontend.md#settings-navigation)。前端发送检索、预览、确认和复查意图，后台任务与会话继续运行。Mock 只提供模拟内容。Go 管理原生环境身份、能力、来源、操作计划和证据。各 Agent 的原生环境持有唯一生效配置。清空 Argus 缓存不影响原端使用。

**安装路径。** 市场和本地来源生成候选。宿主解析到实际实例、profile、工作树与物理目录，展示变更后按用户选择调用官方接口、跳转原生界面、准备软件包或复制完整技能。非标准安装可交给独立普通 Agent，先计划后批准，宿主在操作后独立核验。所有路径复用同一套冲突、影响、状态和恢复语义。

**运行路径。** 普通对话沿用原生启动、授权、历史及续聊。工具入口按需展示本轮证据。安装结束不触发自动重连、服务注入或消息重发。主控使用独立进程及唯一回环端点。即使原生插件新增命令或 MCP，也必须继续证明与主控隔离。工程执行和业务变更按[新版 R6](63-my-bot-architecture.md#agent-tools)独立核验。

## BV5-18 · Windows .186 · Bot 对话链接

主对话从 Bot 项目读取，带来源的结论从对应任务会话读取，复用普通预览及外部应用设置，不新增 Agent 权限。 [技术设计](../openspec/changes/bot-references/design.md)

Codex 模型目录不完整时有限补查。SQLite v19 持久化按任务核验、按子会话去重的 Bot 清理队列。 [Windows .185 设计](../openspec/changes/session-and-bot-185/design.md)

台面关联独立于执行，使用 Bot ID、主对话与批次定位子会话。SQLite v18 迁移保留普通台面与用户数据。 [Bot 工作台 V3](../openspec/changes/bot-board-v3/design.md)

Antigravity 普通轮次独立监测进展，区分计时器、原端回执与进程清理。 [Windows .183 方案](../openspec/changes/agy-turn-progress/design.md)

时间线复用完整用户轮次索引，按消息 ID 展开定位，导航状态限定在当前会话。 [Windows .181 方案](../openspec/changes/navigate-question-history/design.md)

先提交本地标题，再以原安装和原线程更新、回读。明确排除数据库直写与对话代发。 [Windows .180 方案](../openspec/changes/sync-session-title/design.md)

先完成普通窗口原生定位再最大化。ZCode 运行时用同一句柄核对存活与映像，失败时仅记脱敏阶段、类别、步骤、错误码、耗时和提交状态。 [Windows .179 设计](../openspec/changes/diagnose-zcode-restore-window/design.md)

独立会话保留项目绑定，执行时验证工作树、分支与 Git 公共目录。ZCode 同源双库只读比对。单卡归档在原生确认后以同一笔 SQLite 事务写入本地归档和当前台面成员变更。 [Windows .178 设计](../openspec/changes/fix-session-workspace/design.md)

Antigravity 单读循环按数字 ID 汇合主请求与引导回执。Windows 通过 Wails 托管任务栏叠加图标和 WinRT 通知。装扮通过只读 ZIP 解码后交由前端画布渲染。 [Windows .176 设计](../openspec/changes/attention-and-scenes/design.md)

压缩历史证明限于已验证连接。项目移除原子解除同步，保留原 ID 与外键。 [设计与验收](../openspec/changes/resume-and-remove/design.md)

按实际模型和当前会话的原生声明校验偏好。ACP 共享事件适配，Run 与 ZCode 独立核对窗口。 [统一设计](../openspec/changes/unify-agent-effort/design.md)

调度器维持负载分配，执行器在 turn/start 前用实际模型的原生档位复核每条消息的偏好。 [UI-06 设计](../openspec/changes/codex-effort-context/design.md)

共享窗口承载会话操作，状态以宿主事件为准。 [V3 设计](../openspec/changes/argus-ui-v3/design.md)

Windows 宿主在创建窗口前恢复布局，真实与 Mock 工作区共享显示偏好。 [V2 设计](../openspec/changes/display-window-v2/design.md)

ZCode 单条恢复按原数据源与线程精确读取，原项目身份、有效分支和进程持有者分别校验。 [ZC-12 设计](../openspec/changes/restore-linked-zcode/design.md) · [验收](../openspec/changes/restore-linked-zcode/tasks.md)

ZCode 使用恢复前和恢复后两阶段核对，原生进程独立处置待处理输入。 [ZC-08 至 ZC-11 设计](../openspec/changes/recover-zcode-session/design.md) · [验收](../openspec/changes/recover-zcode-session/tasks.md)

原生线程、进程预设和本地单次授权分层处理，隔离任务与普通会话。 [AG-29 至 AG-34 设计](../openspec/changes/unify-agent-session-access/design.md) · [验收](../openspec/changes/unify-agent-session-access/tasks.md)

区分原生授权交互和权限切换。按线程及连接核对沙箱和审批回执，保留 Bot 角色边界。 [AG-28 设计](../openspec/changes/session-permission-controls/design.md) · [验收](../openspec/changes/session-permission-controls/tasks.md)

会话索引与本地绑定分层管理，原端状态需明确证据，移除优先。 [SYNC-08 设计](../openspec/changes/manage-synced-sessions/design.md) · [验收](../openspec/changes/manage-synced-sessions/tasks.md)

[ZCode 桌面版接入、会话互通与验收](137-zcode-desktop.md) · ZC-02 至 ZC-07

[BT-01–12 · Bot 架构增量（规划）](63-my-bot-architecture.md#bt)　复用内置 MCP、调度、会话、工作树、Git 与事务事件。主控只编排，执行者按目标使用已核实能力，Go 宿主负责绑定、隔离、交付和结算。见[接口契约](05-contract.md#bt-contract)与[存储](07-storage.md#bt-storage)。仅限新 Bot 任务。

[PERF-03–07 · 续聊性能](134-live-chat-latency.md)　独立进程、单读者与按会话版本核验的增量传输。

[SB-01 · 侧边栏 V3](133-sidebar-v3.md)　共享侧栏与列表窗口化。沿用各工作区的会话、待办、同步和工作台返回通道。

**WB-12**　工作台为仅同步的会话投影空闲状态，无需创建执行记录。发起任务后沿用相同会话标识和本地执行记录。详见[会话状态](130-board-status.md)。

[WB-05.1 · 台面卡片列表](132-board-gallery.md)　卡片列表按台面批量读取分组计数，与当前台面差量游标隔离。

工作台 V3（WB-01 至 WB-05）　[宿主轻量状态投影](../openspec/changes/add-session-workbench/design.md)复用执行、决定和原生索引。

[PERF-01](128-long-chat-input.md)　草稿与历史渲染隔离。

[SYNC-01 至 SYNC-07 · 项目同步](127-project-subscriptions.md)　独立元数据发现、SQLite 订阅和按需恢复。

[FIX-31](116-workbench-controls.md)　统一隔离能力、延迟创建和主控材料传输。

[AG-25 至 AG-27](115-session-models.md)　适配器负责模型发现和原生确认，通用调度层依据能力与负载分配。

[FIX-20 工作台修订](114-workbench.md)　#20–#30 共用一个体验版，涵盖目录更换、原线程选模及阅读交互。

[AG-24 自动接入](113-agent-setup.md)　适配器负责受限初始化，宿主统一返回诊断。

[AG-18–23 原生会话](112-native-history.md)　独立进程复用原生 ID，按产品与存储绑定。禁止回放为新请求。

[AG-14–17 设计与验收](110-agent-experience.md)　程序发现、模型发现、产品配置、会话分配分层。协议通道不重复创建产品。

首版模拟实现继续保留。[真实执行层与我的 Bot](#bot-services)定义后续责任边界。模拟命令不直接接入实际执行器。

**设计目标**　用户带着一个本地项目的问题进入 Argus，先拿到可追溯的分析，再决定是否在同一个 Codex 线程继续。任意时刻都应能回答三个问题。当前是哪一个项目和线程、它在等谁、哪一次确认允许了什么操作。

范围对照 [R01–R12](01-requirements.md) 和[版本计划](02-roadmap.md)。运行边界以 [ArgusPort v1](05-contract.md) 为准。当前交付包含详细设计、可执行的协议样例和本地 SQLite 服务，桌面界面按 I1、I2 实现。

## 1. 进程及依赖方向

```mermaid
flowchart TB
  UI["Windows 窗口 · React 视图"] --> Local["路由、草稿、选区、滚动位置"]
  UI --> Actions["应用用例 · 发送 / 回复 / 审批 / 停止"]
  UI --> Read["会话读模型 · createSync"]
  Actions --> Port["ArgusPort v1"]
  Read --> Port
  Port --> Mock["模拟 Codex 与命令"]
  Mock --> LocalData["工作区与偏好适配器"]
  LocalData --> Storage["Go + SQLite 本地服务"]
  Port -.将来.-> Bridge["Wails v3 绑定 · 事件订阅"]
  Bridge -.-> Core["Go 用例服务 · 命令去重 / 状态机 / 事件日志"]
  Core -.-> Adapter["Codex app-server 适配器"]
  Core -.-> Storage
  Core -.-> Win["Windows 项目选择与剪贴板"]
```

本期交付 TypeScript 契约、客户端同步器、Mock 和 Go 本地存储服务。UI 开发保持 React + TypeScript，Windows 宿主沿用 Go + Wails v3 + WebView2。首个窗口已注入业务端口和本地数据接口，组件只依赖接口和读模型。不开放本地 HTTP 端口，不引入远端服务。Mock 返回的路径、差异、工具消息、测试结果都是示例，不读写仓库、系统剪贴板或原生 Agent 配置。

| 层 | 职责与不变量 | 已有或规划位置 |
| --- | --- | --- |
| 视图 | 展示、焦点、快捷输入、选项草稿。以当前会话 ID 派生待处理，不用标题匹配 | [前端设计](04-frontend.md)，I1 起建 |
| 应用层 | 建会话后发送、区分同一次重发和新一轮分析。响应超时时先核对服务状态 | I1 的用例控制器 |
| 同步层 | 先订阅再读快照，消费增量、合并刷新。断开保留最后视图，不自动提交 | [sync.ts](../frontend/src/client/sync.ts) |
| 端口 | 三个方法，纯 JSON 数据。请求、命令、轮次各有独立标识 | [argus.ts](../frontend/src/contracts/argus.ts) |
| 模拟服务 | 维护唯一会话事实、问题、报告版本、执行阶段、幂等记录。推进器只供测试或演示驱动 | [mock](../frontend/src/mock) |
| 本地数据 | 界面偏好、项目索引、会话、报告和回执持久化 | [SQLite 服务](07-storage.md)，[T02 窗口绑定](../internal/storage/bindings.go) |
| 将来宿主 | 进程启停、目录身份和实际权限校验、文件输出、原生线程恢复。前端无法直接拼接终端指令 | 真实接入阶段另建 Go 适配器 |

## 2. 数据模型与身份

| 实体 | 键与关系 | 生命周期 |
| --- | --- | --- |
| Project | `id` 标识工作目录，`baseRevision` 是分析所依据的工作区版本 | 再开同一目录移至最近顶部。同名目录不合并。真实版须识别目录别名和不同 worktree |
| Session | `id` 属于 `projectId`，绑定 `agentId + threadId`；`modelId` 是实际选择的固定模型 | 单会话同一时刻只允许一个活动轮次。切后台不取消，不复制线程 |
| Turn | `sessionId + turnId` | 发送产生分析轮，批准后在相同线程启动独立修改轮。停止针对具体轮次 |
| Pending | `sessionId + turnId + requestId + revision` | 一个等待中的会话只有一项有效请求。处理、停止或替换后旧请求失效。待处理为派生列表 |
| Report | `id + version` 绑定项目、会话、原生线程、来源轮次与基线 | 内容和路径按版本保留。文件名、标题、外部路径和复制动作均不构成授权 |
| Change / Verification | 隶属会话本次修复 | 只展示本次模拟变更。结果区分未运行、通过、失败；拒绝执行测试不会抹掉已有变更 |
| Receipt / Event | `commandId` 标识一次意图，`seq` 表示工作区内已提交的状态顺序 | 回执不代表任务完成。新客户端恢复时先取快照，不回放历史写命令 |

`threadId` 对 UI 为不透明值，由宿主维护。未来原生线程的唯一性还需包含本机 Agent 配置身份。若原生线程不能续接，保留只读记录并提示重新分析，不能静默创建新线程再沿用旧批准。

## 3. 会话状态机

```mermaid
stateDiagram-v2
  [*] --> idle: 创建
  idle --> running: send
  running --> waiting: 单选题 / 方案 / 命令
  waiting --> running: 答题 或 批准修改
  waiting --> idle: 拒绝方案
  waiting --> completed: 允许验证 或 拒绝验证
  running --> stopped: 停止
  waiting --> stopped: 停止并作废请求
  running --> failed: 分析或执行失败
  waiting --> failed: 基线变化或执行失败
  stopped --> running: 新一轮分析
  failed --> running: 新一轮分析
  completed --> running: 后续提问
```

`phase` 独立于 `status`。分析阶段允许问答和生成报告。仅批准当前报告才进入修改阶段。修改轮等待验证命令时可查看已产生的变更。命令被拒绝时流程可结束，`completed` 只表示本轮结束，验证状态由 `verification.status` 单独显示。预期的测试失败为 `completed + failed`，执行器自身出错才是会话 `failed`。

断线是客户端状态，不能把所有会话改成失败或已停止。活动区、待处理与历史三处引用同一条记录。窗口内的滚动位置、输入框草稿、未确认选择和焦点不写回服务状态。

## 4. 关键时序

```mermaid
sequenceDiagram
  participant U as 用户
  participant F as 工作台
  participant P as ArgusPort
  participant A as 模拟执行器
  U->>F: 选择项目和固定模型，发送问题
  F->>P: createSession → send
  P-->>F: 回执及状态变更
  A-->>F: text.delta 与单选请求
  U->>F: 选择并明确确认
  F->>P: answer · 仅当前请求
  A-->>F: 保存报告 v1，等待审批
  U->>F: 核对路径、方案与范围
  F->>P: decideProposal · 版本和基线
  alt 拒绝
    P-->>F: 保留报告，回到空闲
  else 批准且仍有效
    P-->>F: 同线程新修改轮
    A-->>F: 变更与独立的验证请求
    U->>F: 仅本次允许或拒绝
    F->>P: decideCommand
    P-->>F: 变更与验证状态
  end
```

事件始终通过端口送达。一个项目的挂起问题不阻塞其他项目。模拟执行器按会话手动推进，允许先挂起 A 再推进 B，用于验证焦点和待处理隔离。首版无多任务编排、工作树并发写或自动派发。相同项目进入修改时还需核对基线，其他会话针对旧版本的批准不得生效。

## 5. 幂等、恢复与真实接入设计

1. UI 为一次明确动作保留一个 `commandId`。原样重发取得原回执，换参数复用同一 ID 被拒绝。服务在修改状态前复核有效轮次、请求和报告，处理后旧请求立即失效。幂等与请求有效性两层都要检查。
2. 服务变更先提交状态与游标，再通知订阅者。客户端先订阅再读取快照，只合并本会话、本轮、本消息的连续增量。遇到序号缺口或身份不匹配时重读。快速切换项目只切换显示目标。
3. 本地偏好和模拟工作区已通过 Go 服务保存到 SQLite。恢复时先读设置，再加载工作区并按项目核对上次会话 ID。后续真实报告导出再采用临时文件写入与原子替换。文件名和路径不能作为授权依据。
4. 将来接入 Codex 时先核实本机 CLI 版本、初始化能力、线程创建与续接、问题请求、命令请求、取消和断线后的可恢复性。原生请求 ID 仅在所属连接代次内有效。恢复时先查询真实线程并对账，失效问题标为待重新发起。遇到已下发但无结果的写操作不自动重试。
5. Go 宿主应在同一临界区核对修改租约、工作目录、基线和方案版本，持久化已消费标识，再发送一次执行指令。两个会话竞争同一工作区时只允许一个进入修改。真实只读约束、授权范围或原线程恢复无法验证时，保持只读并说明原因。

## 6. 开发与验收边界

- 事件日志只记录关联标识、耗时、状态迁移和错误码。默认不记录提示词、文件正文、目录全名或凭据。
- 生产适配器用与 Mock 相同的契约样例验收。实机上还要验证 Windows 中文路径、IME、DPI、断进程恢复以及仓库实际变化。Mock 的绿色结果不能签发真实写入能力。
- 企业护栏沿用冻结设计。本期只使用从初始即关闭的标准配置，不设计运行时开关，不执行相关场景或边界测试。

## Q35 · 启动顺序

[本地存储启动提示](58-startup-recovery.md)在 Wails 注册服务前由 Windows 宿主处理。存储成功后才继续装配。重试不触发工作区命令。

<a id="bot-services"></a>
## 真实执行层与我的 Bot

### V5 责任边界

[落地记录](118-bot-v5-delivery.md) · [验证范围](119-bot-v5-acceptance.md)。独立主控当前限定可核验的 Codex。对话引用不改变批次所有权。查询走本地账本，发送讨论材料与规划走隔离上下文。

按[六条约束与现有实现盘点](63-my-bot-architecture.md#bot-v5)增量改造。React 展示对话、任务、决定和证据投影。Go 宿主解析目标和可信角色，掌管计划、任务、权限、委派、结算和通知。主控接收最小材料与已有结果，只能提议；独立子会话按任务执行，受控写入和 Git 复用已有宿主服务。两类角色不能互换或自行确认完成。

新入口复用项目绑定、执行服务、调度、决定、工作树、测试和 Git 回执。拆开对话与批次，收窄通用问答入口，补充投递确认、跨批就绪顺序与事件消费。[接口](05-contract.md#bot-v5-port)和[数据](07-storage.md#bot-v5-storage)为目标契约，不改变普通会话和 Mock 隔离。

### 内置 MCP 编排增量（BV5-10 至 16）

[主控通道与时序](63-my-bot-architecture.md#bot-mcp)定义 Go 进程内的 MCP Server。Argus 通过 stdio 管理隔离 Codex 回合，主控通过专属回环端点选择工具，Wails 与 MCP 共享同一宿主命令与授权。原生回执驱动调度器，另设持久事件消费者唤醒主控。工具连接、模型进程和页面都可以先于任务结束。普通只读连接保持全部 MCP 禁用，Mock 只复用视图。

### 既有分期设计与实施记录

[独立架构设计](63-my-bot-architecture.md)定义任务和授权的生命周期。[协议](05-contract.md#execution-vnext)与[数据归属](07-storage.md#execution-storage)均为增量设计。早期 Go 宿主以单会话独立 Codex 进程提供只读能力。

| 归属 | 建立时间 | 责任与复用点 |
| --- | --- | --- |
| 桌面工作台 | V0.1 | 按项目展示普通会话、草稿、来源、待处理和结果。只发意图、订阅投影，不持有写入权限 |
| 执行服务 | V0.1 | 封装现有 live.Service 和 agent.Catalog，维护会话、执行、原生线程与回执。按实际能力选择适配器，独立运行无需 Bot |
| 决定与证据 | V0.1 | 维护请求、版本、有效范围和一次消费，返回可复查的结果。Bot 和普通会话复用同一请求与验收证据 |
| 项目级 Bot 编排器 | V0.2 | 持有来源、计划、任务、依赖和分组。宿主模型只提议，Go 判定与派发。经共用执行服务投递，消费回执，生成批次投影 |
| 调度与工作区 | V0.3 | 统一选择模型、预占和释放资源、核对工作树及写入权。Bot 名额只是其中一条约束。界面计数不能发放名额 |
| 交接与交付 | V0.4–V0.5 | 共用执行身份、版本、工作树和 Git 回执。交接补充新绑定，交付按明确授权逐分支推进，不另起 Bot 专属 Git 客户端 |

Go 宿主内直接调用有类型的服务，Wails 只供界面使用。原生适配器不依赖 Bot 包。主控和执行者各自保持独立上下文。执行结束通过持久化事件回传，禁止依赖模型轮询、解析最终聊天文案或持有数据库事务等待模型。关闭窗口不触发重派。本阶段不承诺 Argus 退出后有系统服务继续工作。

V0.1 要先解决三个具体耦合点。[现有启动](../internal/live/engine.go)将 new 与第一条消息绑定，预览计划时不得调用。现有 Session.State 同时描述连接和轮次，不能直接当任务状态。[ReadEvents](../internal/live/store.go)只返回变化会话的最新投影，且游标历史会裁剪，不能作为可靠结果通知。保留现有 UI 读法，为正式执行逐步增加持久回执。

### V0.1 实施状态

[项目身份与执行](65-live-workbench.md)、[决定](66-live-decisions.md)、[单文件修改与命令](67-controlled-edits.md)和[结果回执](68-execution-receipts.md)已在独立会话路径落地。真实执行使用 Go 宿主管理的独立 Codex App Server，原生进程只读。获准的单文件替换和固定测试由宿主实施。实际接口及表以 LIVE-05 至 LIVE-08 的契约和存储章节为准。

[MOCK-UI](69-mock-ui.md) 仅在 React 内部持有体验数据，无生产编排、执行适配器、业务存储或交付接口。用户确认后，正式实现使用下述独立服务。

### V0.2–V0.5 本机任务执行

[项目 Bot](70-project-bots.md)绑定本地项目。Codex 独立进程生成只读计划。批次保存来源、版本和任务清单，用户确认后宿主按依赖和名额派发。任务引用会话和历次结果。Codex 与 OpenCode 各自使用独立原生上下文。OpenCode 可承担文本分析，受控修改仍由 Codex 会话发起，宿主执行。

[工作树](75-task-worktrees.md)跟随任务。交接只传文本和证据快照。归档保留原分支，清理单独核对。交付前重新绑定当前项目、分支、HEAD、推送地址与已验证文件内容。按提交、推送和 MR 分段保存回执。详情见[联验记录](82-task-integration.md)。

自动交付由宿主在任务验证结果落库后发起。复用普通会话的 Git 预检和交付方法，按确认时的仓库基线和最高动作逐项执行。手动交付单独取得具体分支的核对令牌。[范围与回执](83-delivery-scope.md)

## GA-01 · 本机目录投影

独立会话库 v9 → v10 按原迁移流程先将快照保存在用户目录的 .argus/db 下，再通过事务增加 project_display。原 live_projects 和执行外键不变。会话列表归属与置顶、历史状态随 live_sessions 保存。搜索读取主机已载入的会话与当前批次记录，响应仅含会话标识和命中摘录。Mock v3 不变。见[数据约束](102-live-catalog.md)。

## GA-02 · 共享迁移流程

主机在 WebView 初始化前分别打开两个数据库。internal/profile 负责版本判断、升级前快照和事务，具体迁移语句仍由各库维护。先核对快照的 user_version 与 quick_check，再同目录改名。事务内重读版本、执行脚本、核对目标版本及 quick_check 后提交。两库独立，本机会话库无法打开时仍保留模拟工作区入口。见 [GA-02](103-profile-upgrade.md)。

### UI-RE · Windows 工作台还原

共用展示组件，按来源注入数据和动作，禁止模拟状态触发真实操作。[范围与验收](108-ui-restoration.md)

### AG-13 · 本机 CLI 多版本选择

公共发现器收集可信本机路径，适配器单独验证入口与协议，Catalog 稳定优先可用程序。[设计](../openspec/changes/select-agent-installations/design.md)
