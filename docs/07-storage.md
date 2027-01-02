# Windows 本地存储 · SQLite v1

<a id="bne"></a>
## BNE V2.1 · 任务与原生执行事实（.254 体验版）

[.254 实施范围、运行截图与验证记录](evidence/bne-254/README.md) · 本地回放、云端账号与企业实机分项记录。

[接口契约](05-contract.md#bne) · [执行方案](173-bot-native-execution.md)

- 沿用 `project_bots` 与现有执行配置保存偏好及信任确认版本。保存安装、项目和工具身份引用及摘要。缺失信任记录代表未确认高权限。现有自主接单范围与任务授权仍单独保存。
- 在 `bot_batches`、`bot_revisions` 的任务记录关联授权、尝试、线程、有效策略和工作区。复用 `execution_results` 的角色、结果和用量记录，证据按执行 ID 引用。线程累计量不得跨轮相加。
- 复用 `bot_tickets`、`bot_actions`、`bot_effects` 的外部对象归属与对账记录。原生交付保存授权版本、动作、仓库与分支、预期提交、MR 或评论身份、来源及核对结果。未确认写入只能待核对。禁止将历史宿主动作自动转换为新的发送命令。
- 事实、当前投影和 `bot_wakes` 在同一事务内更新，提交后唤醒。按执行与事件 ID、外部对象与事件版本、问题与答复修订号分别去重。恢复时先校验租约、授权和原生状态，再决定是否续办。进程句柄、可用密钥、完整 MCP 环境和登录材料不入库。
- 仅保留必要的脱敏依据与历史可读性。若现有 JSON 或唯一约束不足，实施时补充最小索引与迁移说明，不并建一套任务库。

## INPUT-10 · 输入框预测统计（.252）

在 `%USERPROFILE%\.argus\log\statics\input-prediction-YYYYMMDD.json` 保存 [Live 输入框预测日统计](171-prediction-statics.md)。按 UTC 日期累计，保留 7 天。不改数据库结构。

## INPUT-09 · 输入框预测（.251）

复用现有 agent_preferences 与 live_sessions 的 JSON 字段，无 schema 迁移。预测设置与默认 Agent、模型轮询池独立。Habits 仅保存阶段、动作类别和时间戳，同一会话同一阶段只记一次，随会话数据管理。只读取同项目、其他未归档且未解除关联会话最近 90 天内的最多 5 个样本，同一动作至少 3 次且占比至少 75% 才附加到提示。关闭后不再学习或调用，切换 Agent 保留证据。候选不进入 live_items，采纳后由用户发送的消息按普通会话存储。

## BTO · 回执及复核

沿用 bot_batches 与 bot_revisions 的任务 JSON。Goal 引用本轮用户消息及要求，Outcome 保存复核键、结果、证据范围、结论、依据和提醒，Supplement 记录已自动补充的目标摘要。移交说明沿用 Handoff.Note。bot_wakes 保存引用和逐项判定投影。复核事务提交后才加入内存动作队列，重启不重放自动发送或推送。

execution_results 的可选 BotRole 区分 controller、worker、review。ThreadUsage 只记录提供方报告的线程累计快照，缺失项为未知。不得跨轮累加或当成本轮费用。云端对照按单次模型响应的 usage 计算。无需迁移或新建表。

## #129 · 工作区数据库命名

| 当前文件 | 数据 | 旧文件（至 0.6.0.246） | 新备份前缀 |
| --- | --- | --- | --- |
| `argus.db` | Live v29，所有 Agent 的会话、项目、Bot 和执行历史 | `codex.db` | `live-v` |
| `mock.db` | Mock v4，模拟状态以及原有的通用界面和窗口偏好 | `argus.db` | `mock-v` |

数据库仍在同一用户的 `.argus/db` 下。首次打开时先用表结构识别旧模拟库，完成备份、合并 WAL 和改名，再处理旧真实库。每个文件单独改名，第二步尚未完成时重启可继续。遇到目标冲突、未知结构或无法取得独占访问时停止对应迁移，保留数据。只改文件归属，不改变 schema 版本和两套工作区的访问权限。下文历史工单中的文件名指各版本发布时的路径。恢复步骤见[安装与恢复](21-windows-release.md)。

<a id="bex"></a>
## BEX · 执行配置与移交持久化（.246）

沿用 SQLite。创建后的主控身份不可编辑。沿用 Live schema 29，复用原 JSON 快照和修订条件写入。

| 存储位置 | 实现与一致性 |
| --- | --- |
| project_bots.data | 保留 HostAgent、Program、HostModel、WorkerPools 和 Limit。增加子任务绑定（跟随或显式通道与安装引用）、策略类型、固定模型和策略修订。空池不解释为固定模型 |
| bot_scopes、bot_policies、bot_ownership | 范围快照绑定接收方、安装和有效模型集合，策略与配置同事务提交。保留旧范围及认领证据。仅重绑仍覆盖的原任务，不能批量改写旧许可 |
| bot_batches、bot_revisions、bot_tickets | 在 Task 保留选择依据、策略快照、当前尝试与移交引用。已有 Ticket 继续关联原任务。保留旧授权、工作树租约、证据与结果索引 |
| Task.Handoff | 移交 ID、源 Attempt、会话、接收者、模型、补充说明、进展、状态与确认时的工作树指纹。当前值随 bot_batches 条件写入，旧值和授权随 bot_revisions 归档。单任务只持有一个当前意图，不新增并行的移交表 |
| bot_assignments、execution_results、动作回执 | 保留原活跃写者唯一约束，补上无 Ticket 或无工作树时的任务级独占校验。停止证据与原尝试归档，新执行在实际绑定时取得唯一写权。旧执行回执不可覆盖新尝试 |

先提交暂停意图再发中断。匹配的停止回执与待决定状态一并写入。打开预览时据此生成摘要和内容指纹，确认时重新计算。确认或恢复使用条件更新消费唯一决定、登记新许可与待执行意图，再唤醒调度。实际派发前记录发送身份，按回执绑定尝试。数据库事务不跨进程调用。启动时先协调现有 interrupted 恢复与移交记录，停稳未证实或投递不明时只读核查，原决定继续等待。明确未派发的已批准项按原调度恢复规则处理，不自动重发。保留工作树直到原任务正常回收。

<a id="baw"></a>
## BAW · 主动工作存储（Live schema 29）

| 持久化对象 | 用途 |
| --- | --- |
| bot_policies、bot_scopes | 当前策略、关联对话、修订、租约、下次运行时间和不可变确认快照 |
| bot_checks、bot_seen | 检查状态与所见版本。记忆按 Bot、来源、账号标识、项目和指令分区。调整周期不重建存量 |
| bot_ownership | 来源、项目和业务 ID 构成唯一责任键。关联原批次、Ticket 与查询证据 |
| bot_tickets、bot_batches、bot_links、bot_messages | 复用手动执行的业务目标、会话归属、批次和消息 |
| bot_incoming、bot_routes、bot_actions、bot_effects | 检视意见收件、续办、同分支推送、逐条回复与回读 |

完整轮的记忆、认领、任务授权、批次和对话投影在同一 SQLite 事务写入，提交后唤醒调度。检查中退出在重启时释放租约并记录中断。结果不明的回复只回读，不盲目重发。工具凭据留在原生服务配置。旧事件源订阅不自动启用。见[实现与验证记录](163-baw-implementation.md)。


## BG-01 至 BG-05 · Bot 会话收纳

Live SQLite 22 增加原生容器和成员映射，保留原始会话身份与工程权限。按 bot_batches.bot 回填已有子项，不触发原生写入。bot_native_containers 的主键为 Bot、产品和来源范围。bot_native_members 以本地会话为主键，与 live_sessions 在同一事务更新，供原生扫描与目录同步去重。见[设计与验收](159-bot-native-groups.md)。

## PA-13 · 项目助手复核与历史知识

沿用 assistant_activity，pending/ 只保存会话、执行与授权代次，quiet/ 保存静默活动。两者均不计入未读。 见[技术方案](158-assistant-review.md)。

## PA-12 · 只读项目助手

配置 JSON 新增 ContextVersion，旧授权不能升级。保留历史活动，新增工具读取元数据。 见[设计与契约](157-project-context-agent.md)。本节优先于 PA-11 的旧检索策略。

## PA-11 · 项目助手 V4

本地配置增量写入既有 JSON，固定项只存来源定位。缓存随配置失效，不持久化索引源码或未发送草稿。 详见[架构与契约](155-assistant-evidence.md)和[验收](../openspec/changes/project-assistant-evidence/specs/project-assistant/spec.md)。

<a id="pa"></a>
## PA · 项目助手 V2.1（.222）

Live 的 codex.db 沿用 GA-02 备份流程迁移到 v21。无配置即关闭，升级不运行模型。物理定义见 [assistantSchema](../internal/live/assistant_settings.go)。

| 表 | 持久化数据 |
| --- | --- |
| project_assistants | 项目主键与独立配置 JSON，修订用于并发保存核对 |
| assistant_reviews | 每项目每会话一条当前证据版本、建议和稍后处理标记，历史从活动读取 |
| assistant_actions | 命令主键，项目、会话、证据联合唯一，后继执行号唯一，与普通发送同事务 |
| assistant_activity | 事件 ID 唯一，按项目与 seq 查最近记录，含可用来源、回答与上下文数据 |
| consumer_offsets | project-assistant-v1 消费提交的执行回执，pa-read/项目 ID 单独保存已读位置 |

复用 executions、execution_results、live_operations、command_bindings 和原消息，按需投影跟进范围，不另存原会话副本。启动从当前事件水位开始，历史执行可查，未完成的助手推理不自动重发。归档或解除关联后隐藏来源。关闭助手保留活动及已受理的原执行，移除项目时一并关闭助手。Mock 使用独立浏览器存储。

Windows .207 的 `codex.db` 升级至 v20（自动备份后执行）：首次启动不再自动向 `live_projects` 登记内部默认目录；从旧版升级时，若内部默认目录 `conversation` 不含自定义显示、会话、索引、同步订阅、Bot、任务或执行记录，则移除该空默认项目行，保留用户同名仓库与本地文件。`agent_preferences` 的 `Products[id]` 新增可选字段 `DefaultAccess`，重启后保持各 Agent 新建普通会话的默认权限偏好。

## Bot 工具授权 V3.1

沿用 project_bots.data 保存工具引用与主控标识，日志仅保存调用元数据，不复制原生凭据。 [技术方案](../openspec/changes/bot-tool-grants/design.md) · [验收](../openspec/changes/bot-tool-grants/tasks.md)

<a id="agent-tools"></a>
## 工具与技能 · 最小本地记录

[安装流程](../openspec/changes/manage-agent-tools/design.md) · [契约](05-contract.md#agent-tools)。沿用现有 SQLite 与用户目录，实际迁移按实施时库版本评审。EXT-03 在 codex.db 首次操作时按需创建 native_operations(id, target, data)。仅存名称、目标引用、范围、动作、摘要和状态，未确认计划仅在内存中保留十分钟。

| 逻辑记录 | 最小字段 | 生命周期 |
| --- | --- | --- |
| 原生发现缓存 | 安装、profile、作用域、物理根引用、原生对象 ID、来源、修订、上次核实时间 | 可重建。原端修改、切换账号、清单刷新或版本变化时失效。离线结果标旧 |
| 市场缓存 | 公开来源、发行物 ID、版本、摘要、检索时间 | 限时清理，不保存私有搜索内容、认证头或原始服务配置 |
| 操作与步骤 | 操作 ID、目标及步骤、用户确认摘要、原生版本、前后摘要、执行方式、安装会话引用、结果与核验时间 | 操作、物理目标和步骤联合幂等。短事务更新，不持锁执行外部程序。重启只核对未完成项 |
| 归属与恢复索引 | 来源版本、目标定位引用、本次变更范围、前后指纹、受保护备份引用及保留期 | 只还原匹配当前修订的本次对象。外部变化后人工核对。清除本地记录不卸载原端工具 |

计划令牌限时驻留宿主。凭据由原生环境或 Windows 当前用户受保护存储管理。必要备份限当前用户、加密且有到期清理，不进入通用导出、日志和恢复包。无法安全备份时不自动覆盖。不得把完整配置、可执行命令、原始提示词或密钥持久化为运行配置。旧设计未实施，无分配表要迁移。数据库恢复不回写原生文件、不重放安装。

<a id="r6"></a>
### EXT-14 · 工具授权与查询审计草案

[.200 已落地字段](148-bot-readonly.md)仅含最小审计。许可和预览只存于内存，下列跨回合追溯字段为后续目标。

- 与普通安装记录分离。主控许可按授权 ID 和修订记录用户确认来源、Bot、主对话、项目与业务空间、安装、接收方、原生服务身份和工具契约修订、参数范围与字段摘要、额度、期限、撤回及失效时间。逐工具一条，授权与撤回均按操作 ID 幂等，当前授权和变更记录同事务写入。完整运行绑定仅驻留宿主内存。
- 每次查询关联匿名回合、调用 ID、授权修订、工具标识、来源引用、耗时、返回数量、截断和结果码。审计不记问题单正文、原始实参、响应、游标或秘密。对话只保留获准显示的摘要与来源，标注接收范围，后续组装上下文继续按接收方过滤。
- 到期、重启、归档、解绑、身份或工具版本变化后不沿用旧运行许可。备份恢复不激活旧授权。旧角色名称、服务目录与普通安装不能推导主控许可。工程执行、业务变更、Git 交付各自关联独立授权与回执。

Windows .175 的 codex.db 升级至 v17。removed_projects(project) 以项目 ID 为主键并引用 live_projects。移除时在同一事务内记录标记、清除 project_subscriptions 和旧 CodexSync。保留目录身份、会话、索引、Bot 与工作台。显式重加相同路径和文件身份后解除标记。升级前沿用自动备份。

argus.db v4 增加独立的显示偏好和窗口位置，原有工作区记录保留。 [V2 设计](../openspec/changes/display-window-v2/design.md)

<a id="bt-storage"></a>
## BT 执行存储增量（设计）

[契约](05-contract.md#bt-contract) · [工单](135-bot-autonomous-execution.md)。仍在本机现有 SQLite 中保存。以下是逻辑记录与约束，本轮不新增迁移。沿用 `bot_batches`、`bot_revisions`、`bot_messages`、`executions`、`execution_results`、`bot_watches` 和 `bot_wakes`。

| 拟增记录 | 标识、约束与恢复依据 |
| --- | --- |
| 任务授权与执行上下文 | (taskId, scopeRevision) 唯一，记录用户来源、对象摘要、有效状态和替代关系。按 executionId 绑定尝试与授权，保存预算已用量。委派去重按来源、计划、选择和目标摘要，不依赖刷新次数 |
| 工作树租用 | workspaceRef 关联项目、仓库身份、任务、规范路径、分支、基线、所有者、活跃执行和回收状态。一个活跃写入者。先登记准备意图，再建树并核实。回收前再次核对所有者、未交付成果与占用 |
| 偏好与交付动作 | 项目偏好版本与授权快照分开。动作键唯一，先持久化意图，事务外执行 Git，每步回写实际结果。保存脱敏远端身份与提供方引用，禁止保存认证材料 |
| 证据与验收 | 按 resultId 和 evidenceRevision 追加，保留每次尝试、变更指纹、可核查的结果与引用。按来源对话、批次、已选集合、证据版本集合和唤醒原因合并。智能总结单独存放，不覆盖原事实 |

任务变更、事件与待处理通知同事务提交。CLI 启动、工作树和远端操作不能依赖数据库回滚撤销。重启先恢复映射、决定及游标，对执行中的外部动作核对实际状态，未明标为待核实。不会自动重发指令、补做 Git 或重新授予权限。仅可无副作用地恢复投影与待处理通知。

升级按批次区分旧记录与 BT 契约版本。旧 `Mode`、`Authorization`、`needs_review`、手工确认与已有回执原样保留。读取、迁移或打开旧批次均不生成新授权。需要新能力时用户明确发起关联任务，保存原引用。实施时同步备份恢复范围和版本兼容检查。模拟数据独立存放。

## 既有设计与交付记录

[真实执行与任务存储规划](#execution-storage)与现有模拟数据隔离。本次没有 SQL 迁移。

本期已实现 [Go 存储服务](../internal/storage/service.go)、[初始迁移](../internal/storage/migrations/001.sql)、[读写接口](../frontend/src/contracts/local.ts)和[前端装配](../frontend/src/client/workspace.ts)。本地配置和恢复记录使用真实 SQLite。记录中的 Codex 回复、项目变更、验证输出和报告路径仍为模拟数据。[Wails 窗口](../main_windows.go)通过[专用绑定](../internal/storage/bindings.go)提供五个本地数据方法。

## 文件归属

Windows 启动时由 Go 的 `os.UserHomeDir()` 解析当前用户目录，首次打开自动建目录。前端无权指定数据根目录。

```text
%USERPROFILE%\.argus\
├── db\
│   ├── argus.db          真实工作区
│   ├── mock.db           模拟工作区及界面偏好
│   ├── *.db-wal          SQLite 管理的写前日志，按需出现
│   └── *.db-shm          SQLite 共享内存文件，按需出现
└── log\
    └── argus.log         服务启动记录，使用 UTC
```

此阶段只创建 db、log 两个子目录。Markdown 正文保存在 SQLite，示例路径只作显示，不生成报告文件。以后真实导出再增设 reports。日志不写入会话正文、目录名称、账号、凭据或 SQL 参数。SQLite 文件本身未加密，遵循 Windows 用户目录权限。不要把凭据或访问令牌存入偏好、日志和快照。

## 业务分界与表结构

数据库使用 `modernc.org/sqlite`，无需 CGO。外键、WAL、单写连接、5 秒忙等待。首次启动在事务内执行 001.sql、[002.sql](../internal/storage/migrations/002.sql) 及 [003.sql](../internal/storage/migrations/003.sql)，版本提升到 3。现有版本 1 或 2 的数据库先备份，再执行尚未应用的迁移。后续变更通过递增迁移处理。只允许一个宿主持有工作区写入权。

| 表或视图 | 主键、主要列和关系 | 使用位置 |
| --- | --- | --- |
| ui_settings | 单行 id=1。theme、sidebar_collapsed、continuous_summary、last_project_id、last_session_id、last_model_id、updated_at | 主题、侧栏和上次定位。默认跟随系统，侧栏展开。上次选择仅作提示，恢复时重新匹配可用对象 |
| mock_runtime | 单行 id=1。seq、serial、codex、clocks、extensions、saved_at | 全局事件序号、标识生成、连接样例和各轮次的模拟进度 |
| mock_projects | id，唯一 position，data | 最近项目排序和模拟工作区基线 |
| mock_sessions | id，project_id 外键，thread_id 唯一，position，data | 项目索引按 project_id 和 position 取会话。data 存模型、阶段、请求和当前结果 |
| mock_messages | id，session_id 外键，position，data | 会话内按顺序恢复消息和工具记录 |
| mock_reports | id，session_id 外键，version，data | 同会话版本唯一。保留正文、来源、基线和文件范围 |
| mock_outcomes | turn_id，session_id、report_id 外键，position，data | 由修复轮次定位当时的报告、差异与验证输出 |
| mock_receipts | command_id，唯一 position，data | 记录已成功意图的参数指纹和回执。模拟工作区重开后仍可核对 |
| mock_pending（视图） | 从等待中的会话投影 session_id、project_id 和 request | 待处理与对话共用一项请求，避免维护第二份计数 |

```mermaid
erDiagram
  mock_projects ||--o{ mock_sessions : contains
  mock_sessions ||--o{ mock_messages : displays
  mock_sessions ||--o{ mock_reports : produces
  mock_sessions ||--o{ mock_outcomes : records
  mock_reports ||--o{ mock_outcomes : identifies
```

`data` 是对应契约对象的 JSON。会话主行剔除已进入子表的消息、报告和历次结果。ID、版本、排序和外键单独建列，避免按标题或文件名匹配。UI 偏好与样例工作区互相独立。

## 服务接口

| TypeScript 调用 | 参数与结果 | 时机 |
| --- | --- | --- |
| LoadPreferences() | Promise&lt;Preferences&gt; | 进入应用读取主题、侧栏、专注偏好、最近项目、会话和模型 |
| SavePreferences(value) | 完整 Preferences，返回 Promise&lt;void&gt; | 明确应用偏好或变更定位后保存。不保存未提交的输入、焦点和临时选项 |
| LoadWorkspace() | Promise&lt;string&gt;，新安装返回空字符串 | 读取同一事务状态的恢复记录，按契约重建 Mock |
| SaveWorkspace(checkpoint) | 版本 1 的内部 JSON 字符串，返回 Promise&lt;void&gt; | 将状态、消息、审批与回执一起提交。界面无导入任意 JSON 的入口 |
| SaveSettings(value, checkpoint) | Preferences 与内部 JSON，返回 Promise&lt;void&gt; | 设置中心将偏好与模拟工作区合并为同一事务 |

Go 宿主启动后调用 `storage.Open()`，只将以上五个方法接到前端。宿主负责在退出时调用 `Close()`。界面通过 `openWorkspace(local)` 取得 `port`、`preferences`、`savePreferences` 和 `saveSettings`。Mock 推进器只在装配层持有，不暴露给业务组件。TypeScript 与 Go 两端用同一组正常交互数据核对。Windows CI 另行启动实际应用验证保存与重开。

## 提交顺序与规模限制

1. 客户端串行处理用户命令与模拟推进。先在临时 Mock 生成下一状态，再调用 [保存 SQL](../internal/storage/save.sql)。事件在事务成功后发布。
2. SQLite 在一次事务中替换小规模的模拟工作区。单独的 SaveWorkspace 仅操作 mock_ 表，SaveSettings 同时更新 ui_settings。命令执行进度和回执与业务对象一起落库。
3. 重新打开时，[读取 SQL](../internal/storage/load.sql) 按存储顺序组合消息、报告、结果与回执。加载状态不会触发分析、批准或测试。真实 Agent 的有效会话与授权仍应由将来的宿主核实。
4. 这个实现适合首版小规模样例。每次提交会重建模拟数据，不能直接用作生产流式写入策略。真实接入前应以项目、会话和轮次为单位增量写入，批量合并文本分片，保留独立的生产表和迁移路径。禁止将模拟记录升级为已获授权的真实任务。

## 验证

只做正常主流程。前端用例完整提交问题、方案和单次命令，在适配器上保存并正常恢复。Go 用例使用临时用户目录、新建真实数据库，保存同一份样例和偏好，关闭并重新打开核对内容。验证不会接触实际用户目录和业务仓库。

```powershell
go mod verify
go test -mod=readonly -count=1 ./...
```

## B01 · 扩展数据

工作区保存时取出明确投影的字段，将其余顶层快照字段按 JSON 对象写入 mock_runtime.extensions。读取时从该对象开始，用索引表及运行记录重建受控字段，保留空数组、布尔量和子会话关联。与项目、会话和回执在同一事务提交。升级前已保存的项目、会话、报告、回执与偏好不改。升级后旧版不识别版本 2，禁止用旧程序回写。

首次 B01 Windows 运行发现旧投影未存储 relay，页面可见但 SQLite 中没有批次。首包产生的历史子会话仍可从项目打开，缺失关联不按同名标题猜测。修正后通过 Go 主流程正常保存并重开，Windows 脚本另行核对三项来源和重启前后的检查点。

## M02 · 升级前快照

从版本 1 或 2 迁移时，在写事务开始前用 SQLite 自身生成独立快照，不直接复制正在使用的主库。快照命名和手动恢复步骤见 [Windows 安装与恢复](21-windows-release.md)。恢复时不会启动真实工作或重放批准动作。

## Q08 · 数据库版本 3

在 ui_settings 追加 continuous_summary 整数列。0 为工作间隙提示，1 为持续显示摘要。默认 0。Go 的 ContinuousSummary 和 TypeScript 的 continuousSummary 均为布尔值。所有偏好共用 LoadPreferences、SavePreferences，无新绑定。已查看文件和选中行、暂缓的提醒标识与草稿均不写入数据库。现有版本 1、2 分别备份为 argus-v1-*.db、argus-v2-*.db。升级前备份和正常恢复过程由 Go 主流程覆盖。

### Q30 · 跨页设置保存

LocalData 新增 SaveSettings(Preferences, string)。含业务配置的保存操作复用 SaveWorkspace 的校验和写入 SQL，同时在该事务内更新 ui_settings。只更改界面偏好仍使用 SavePreferences。新默认项放入 mock_runtime.extensions 的 desktop 字段，不变更数据库版本。参见[设置中心](53-settings-center.md)。

## Q33 · 旧版数据演练

[安装、迁移和快照恢复](56-upgrade-profile.md)使用一次性目录内的 v2 库和模拟契约检查点。校验完整 JSON 及偏好。校验工具独立构建，不注册到 Wails，不改 schema。

## Q35 · 迁移与版本提示

[启动提示](58-startup-recovery.md)使用 Go 内部错误分类。先读取用户版本，再启用 WAL。发现不受支持的版本即停止初始化。保持 v3 数据、迁移前快照及恢复步骤不变。

<a id="execution-storage"></a>
## 真实执行与任务存储规划

以下为分期逻辑表，已落库部分见文末各工单说明。当前真实会话在用户目录的 `.argus/db/argus.db`，已有 live_sessions、live_items、live_operations、live_events。保留旧路径，未来在同一真实库内单事务追加通用执行记录，保持 Mock 库与真实库隔离。多 Agent 通过 agent_id 和 profile 区分，不能各自复制任务账本。

| 阶段 | 逻辑表与键 | 约束 |
| --- | --- | --- |
| V0.1 | executions(execution_id PK, project_id, session_id, task_id NULL, attempt, state, revision)、native_turns(execution_id, thread_id, turn_id) | 现有 session 主键保持稳定，原生身份按安装、账号、线程和轮次核对。普通会话不建任务 |
| V0.1 | decisions(request_id PK, subject_id, kind, revision, scope_digest, state)、execution_results(result_id PK, execution_id UNIQUE, outcome, evidence_refs) | 仅 pending 可原子消费。一次执行至多一个最终结果，阶段性报告另作事件 |
| V0.1 | receipt_events(seq PK, event_id UNIQUE, aggregate_id, revision, type, ref)、consumer_offsets(consumer_id PK, ack_seq) | 终态和结果事件同一事务。暂存变化与终态分开。按所有有效消费者确认进度保留，不能沿用 UI 的定长裁剪 |
| V0.2 | bots(bot_id PK, project_id, host_ref, revision)、bot_conversations、batches、plan_revisions(batch_id, revision)、grants(grant_id, revision, scope_digest) | 批次归属固定，计划与授权依据保留不可变版本，撤回单独记录。工具只存引用，不存密钥 |
| V0.2 | inputs(source, project_id, external_id, revision)、task_inputs(task_id, input_id, criterion_id)、tasks(task_id PK, batch_id, state, revision)、task_dependencies(task_id, prerequisite_id) | 来源去重，多对多保留验收点。依赖写入时核对无环。非空 task_id 与 attempt 组合唯一，同一任务最多一个有效执行 |
| V0.2 | consumed_events(consumer_id, event_id)、pending_effects(effect_id PK, command_id, state, ref) | 主控消费、汇总和游标提交原子完成。外部动作出事务后执行，记录送达与核对状态 |
| V0.3–V0.5 | bot_limits、reservations、workspaces、handoffs、delivery_steps | 预占与排队状态原子更新。工作树绑定任务，写入权只属当前执行者。交付去重按仓库、源快照、目标、步骤和授权修订核对 |

真实库后续须采用显式版本迁移，先备份、再事务建表和校验，成功后更新 user_version。保留原会话 ID、线程、消息与操作去重记录，历史数据不虚构任务、授权或成功结果。旧 Mock 批次和模拟许可不迁入真实库。恢复前先核对未明的执行、工作区和 Git 事实。只允许补投内部通知，不自动重放用户消息。未来升级的备份和恢复范围必须覆盖该真实库。

### LIVE-05 的实际表

[真实库 v2](../internal/live/projects.go) 在原四表上增加 live_projects、executions、native_turns、command_bindings。以目录身份、会话、用户命令和原生轮次建立关联。普通会话没有 task_id。启动前的旧库备份在同一 db 目录，文件名为 codex-v1-随机标识.db。升级不修改 argus.db。其余规划表仍按工单实施。

### LIVE-06 的实际表

真实库 v3 增加 decisions，按 request_id 唯一保存决定、版本、范围摘要、问题与答案。按执行及状态索引，与消息、操作和 executions 同事务更新。原生请求与管道映射只在内存中存在。备份按升级前版本命名。

### LIVE-07 的实际表

真实库 v4 将 native_turns 主键扩充为执行、线程及轮次，迁移保留已有映射。版本化方案和测试证据保存在 live_sessions 的 Changes 投影，决定和执行状态与原消息共用事务。先记录写入或执行意图，再执行一次外部操作并另存结果。未确认操作不自动重发。

### LIVE-08 的实际表

[真实库 v5](../internal/live/receipts.go) 在备份和事务迁移后启用。execution_results 按执行唯一，结果 ID 另有唯一约束。receipt_events 以递增 seq 排序，event_id 唯一，按种类、主体和版本去重。consumer_offsets 按消费者保存连续确认位置。三者不随 live_events 窗口裁剪。旧执行保留原状态，不补作决定或推测历史结果。正式清理需另行考虑证据引用和未消费记录。

<a id="bot-v5-storage"></a>
## 我的 Bot V5 · 增量数据设计

**实际库 v12。** [迁移入口](../internal/live/projects.go)保留 v11 的 native_bindings。[对话迁移](../internal/live/conversations.go)新增 bot_conversations、bot_links、bot_messages 三张表。旧批次按 ID 建立唯一对话与链接，草稿落库，滚动位置不写库。下表记录逻辑设计。引用使用 bot_links 和消息 ref，委派意图、执行绑定和权限沿用批次修订、现有执行及回执记录，不逐一新增同名表。

继续使用用户目录 `.argus/db` 下的真实 SQLite 库。project_bots 管配置，bot_batches.data 及不可变 bot_revisions 管计划、任务和修订。保持任务 ID 稳定，旧来源下标仅在对应版本内解析。仅增加下列逻辑记录，能投影的字段不另建事实源。

| 记录（候选名称） | 键、引用与用途 |
| --- | --- |
| bot_conversations、bot_messages | 对话主键绑定 bot、project、标题与修订。消息关联对话、作者、来源、内容和材料引用，conversation + seq 唯一。草稿和滚动按对话独立，原生线程不作对话键 |
| bot_conversation_refs | 记录消息到批次、任务、请求或结果的有类型引用。每批唯一来源对话，跟进引用多对多。按 Bot、项目及稳定 ID 验证目标，不复制任务对象 |
| bot_intents | commandId 唯一，保存内容摘要、消息、归属、目标修订、就绪序号、投递状态及原回执。明确区分未投递、已投递、送达与待核实。按 Bot 和就绪序号建立等待索引 |
| bot_assignments | executionId 对应 executions，绑定角色、批次、任务、会话、执行者安装、授权版本与活动状态。任务仅允许一条活动绑定，结束不覆盖旧尝试。主控推理不得占用工程执行绑定 |
| bot_grants | 不可变范围修订和各任务有效引用，保存主体、执行者、动作上限、仓库与基线、路径、命令、远端、分支、使用与失效依据。已有决定和 Git 回执只引用，不复制旧许可 |
| bot_events、bot_offsets | Bot 专属消息、澄清、投递、待机、唤醒及汇总通知，事件号与业务去重键唯一。按流和消费者提交位置。只引用原执行结果，避免双重结算 |

**事务边界。** 首次输入与意图、计划确认与选中集合、名额与绑定、结果与事件各自原子写入。复用 executions、native_turns、allocations、execution_results、receipt_events、consumer_offsets。finishTask 收敛为唯一宿主结算路径，消费端在同一事务更新可见投影、去重与位置，不再第二次推进完成。无执行号的业务事件单独登记。事务外才调用 CLI、Git 或模型。不得落库密钥、原生凭据或完整无关上下文。

**升级与恢复。** 复用 GA-02 的快照与完整性检查。历史每批按 botId + batchId 幂等映射到一个历史对话，保留原项目、任务、来源、请求、修订、会话、结果与工作树。旧查询无明确归属时保留原记录，不按标题合并，不补造消息、授权或成功回执。升级后核对批次和任务数、历史结果引用、原生绑定、待答项和分支事实；无可信执行绑定时仅可查阅或待核对。恢复不得重发外部操作。回退保留新库并按[快照恢复步骤](21-windows-release.md#从升级前快照恢复)处理，不能用旧客户端直接写新库。

## 历史存储变更

### 项目 Bot 与计划

codex.db v6 增加 project_bots，v7 增加 bot_batches 及 bot_revisions。配置和批次有独立版本。保存时按前一版比较，批次指向项目 Bot。每次提交同时留存不可变修订。只读规划使用独立原生连接，规划会话不作为子执行显示，结束后释放进程。

真实库 v8 增加单行 model_pool（模型标识列表与轮转游标），allocations 按 execution 主键记录会话、模型、选择依据和限流说明。当前占用由内存执行态计算。旧会话没有分配历史时不补造记录。

真实库 v9 新增 agent_preferences 保存历史开关、范围和 OpenCode 模型标识。历史按原线程标识在本地去重，首次放入项目下折叠历史。导入仅解析 Codex event_msg 的用户及助手文本。旧库迁移前自动备份。原生凭证由 CLI 管理。

0.6.0.55 沿用 v9，Batch.Worker 随批次 JSON 保存。GitReceipt 与配置随会话存储，结果按原任务查询，无需新建表。历史批次缺省使用 Codex。

### v10 与 GA-02

v10 由 GA-01 引入 project_display 表。GA-02 保持 v10，跨版本时先用 SQLite VACUUM INTO 写入同目录的 .partial 文件，检查旧版本和 quick_check，关闭临时库再改名发布。新库和已达目标版本的库不创建快照。程序目录不保存用户库。安装包与便携包共用 [恢复步骤](21-windows-release.md#从升级前快照恢复)。

## AG-17 分产品调度

沿用 model_pool 的 Codex 游标，其他产品的游标保存在 agent_preferences.data 的 Cursors 字段。OpenCode 两个通道共用 opencode 键。派发事务同时写入执行记录、allocations 和游标，保存偏好先保留库中的最新游标。旧数据无需改表或重新导入。

### BV5-06 活动与通知的物理实现

沿用 v12。bot_messages 用 kind 区分可见消息、材料、activity 和 summary，消息 ID 同时是业务去重键。审批、执行绑定和收齐汇总与批次修订同事务写入。消费端用既有 consumer_offsets 的 bot-v5-activity 游标，按页核对 ResultRecorded 的执行、任务、会话与结果号后追加活动，并在同一事务推进游标。再次进入仅补投影，不重启规划、执行、写文件或 Git。没有单独常驻主控进程。

<a id="bot-mcp-storage"></a>
### BV5-10 至 16 · 主控事件与持久化意图

以下是[目标逻辑设计](63-my-bot-architecture.md#bot-mcp)。实际 v13 表和水位定义见本节末尾。复用能表达同一事实的表。沿用用户目录下 .argus/db 和 GA-02 快照迁移。

| 逻辑记录 | 唯一性及恢复依据 |
| --- | --- |
| 主控回合与工具调用 | runId 绑定来源对话、用户消息或事件引用、角色、能力摘要、起止与释放原因。commandId 关联参数摘要、业务回执和可核对的意图。传输重连不能新建业务身份 |
| 订阅 | 批次、计划修订、已选任务集合摘要、条件及来源对话唯一。记录起始水位、满足原因和当前状态。有效范围变化时重算，旧订阅不得唤醒新版本 |
| 待协调事件 | 复用 receipt_events 与 consumer_offsets，主控消费者独立于 bot-v5-activity。业务决定与输入也保留稳定来源号。按消费者和原事件号去重，按对话顺序记录待处理、领取、已处理或待核对 |
| 汇总版本 | summaryKey 取批次、计划及范围修订、已选任务集合与有序有效 taskId / executionId / resultId 集合。事实卡引用原回执，说明区绑定同一键和有效推理回合，一键最多一份当前定稿，旧版留痕 |

1. 输入和用户所见快照先持久化。派发命令、授权引用、选择及默认关注同事务登记。实际启动前原子预占名额并绑定尝试。已授权但排队的任务不提前创建子进程。
2. 任务结算与回执事件同事务。后台消费者在一次事务中读取增量、核实订阅、合并待唤醒记录并推进游标。注册订阅同步回查当前事实。页面读取不推进该游标，模型输出不产生新的结果事件。
3. 宿主按对话领取唤醒项并保存 runId，提交后调用模型。合并按 requestId 或 summaryKey 进行。回写时再次核对目标修订和结果集合，将引用、定稿与事件完成标记一起提交。重启仅恢复未消费事实和待核对记录，不重发在途调用。禁止在数据库事务内等待 CLI、MCP、用户或网络。
4. 不保存端点密钥、访问令牌、完整工具参数、原生配置或无关对话。升级不为历史回复补造用户授权或新唤醒。恢复后按原 ID 查看事实和已有总结。

**BV5-14 实施。** 真实库 v13 仅增量建立 bot_watches 与 bot_wakes，不回写原有授权与历史总结。复用 bot_messages.seq 和原始执行回执。订阅的 watermark 在本批次内使用 revision，和角色、选择及授权摘要一同界定消费位置。bot_wakes.seq 为待协调队列的本地序号，id 包含有效结果身份或决定号，唯一约束合并重复通知。业务待答直接投影，结果收齐后再进入只读推理。升级检查同步核对新表，旧版快照按原恢复流程处理。

### PA-11 · .224

沿用 v21。project_assistants.data 增加两个可缺省的布尔值。受管工作树在 live_sessions 的 TreeBase 中记录创建提交。assistant_activity 以 pin/ 和 overlap/ 区分固定定位和当前协调状态，另附可读的处理记录。后台匹配不保存输入草稿，差异正文仅在内存使用。关闭权限时删去派生定位和协调快照，保留已产生的活动和原会话消息。
