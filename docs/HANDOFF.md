# 按功能接手 Argus · V0.0.1

## 从一个编号找到全部材料

以 **07C 批量移到项目列表** 为例。在 [设计索引](../design/index.html#07C) 找到确认图，点「查看标注」，再对照 [操作路径](../design/SCREENS.md#m02) 和 [07C.json](../design/specs/07C.json)。按 `route` 打开入口，顺着 `action` 和 `scene` 进入目标状态，用 `expected` 核对结果。状态与派生列表在 `features/history/useHistory.ts`、`threads.ts`，列表界面在 `SessionList.tsx`。

| 交付内容 | 用法 |
| --- | --- |
| 182 个编号 | 每个编号都有一张 [原图](../design/screenshots/) 和一份 `design/specs/<编号>.json`。[标注说明](../design/specs/README.md) 解释字段。用 `sha256` 确认标注和原图匹配，按 CSS 像素读取 `box`。标准画布为 1416 × 900，2 倍原图为 2832 × 1800。 |
| 176 个常规场景 | `method` 为 `computed-layout`。通过 `source` 定位源码入口，结合场景、元素位置、计算样式和 [设计变量](../design/tokens.json) 实现。 |
| 6 张沿用的静态参考 | S01–S05 和 P08 的 `method` 为 `static-png`，只提供原图与静态区域标注，`scene` 为空。它们不计入常规交互回归。 |
| 10 张模拟客户区参考 | [客户区清单](../design/client/manifest.json) 另收录 07A 和 30 各 5 张。1000 × 600、1280 × 720 使用 100%，1340 × 836 使用 100%、125%、150%。用于核对项目列表和团队对话在不同尺寸下的布局，不计入 182 个编号。Windows 实机结果需要单独记录。 |

### 本版新增的 11 个画面

| 场景文件 | 画面与关键行为 |
| --- | --- |
| `20-project-fixes.mjs` | [07G](../design/index.html#07G) 按 P03 偏好展开历史，项目与历史仍分别是 5 和 12 条。[09A](../design/index.html#09A) 未接入 Agent 时保留项目和输入，引导接入，回车不能启动任务。 |
| `21-team-fixes.mjs` | [30A](../design/index.html#30A) 配置团队提交，[30B](../design/index.html#30B) 由主控接收提示词。保留团队草稿和原有 5 个改动文件。 |
| `18-bot-fixes.mjs` | [51A](../design/index.html#51A) 外来 Markdown 先确认项目，再开新会话。[53A](../design/index.html#53A) OpenCode 只能同时运行 1 项任务时，S-1051 等待 S-1050 回传后再启动。[67A](../design/index.html#67A) 只归档 5 个会话，保留工作树，不释放空间。 |
| `19-thread-fixes.mjs` | [H01G](../design/index.html#H01G) 交接保留已确认的账号规则，[H01H](../design/index.html#H01H) 回看原会话时可读交接当时的 3 个文件变更。 |
| `22-dark-actions.mjs` | [H01I](../design/index.html#H01I) 深色交接弹窗，[H02K](../design/index.html#H02K) 深色提交提示词预览。 |

## 模块地图

源码路径相对 `frontend/src`，设计文件路径相对工程根目录。14 个章节共享业务组件。测试文件在 `frontend/tests/visual/scenes/`，以操作链组织，因此部分画面的测试顺序与展示顺序不同。

| 原型章节 | 从哪里打开 | 主要实现 | 验收重点 |
| --- | --- | --- | --- |
| 01–05 首次接入 | `/argus-modes.html#onboard` | `features/modes/DirectSetup.tsx`、`SetupShell.tsx`、`features/settings/AgentSettings.tsx` | 首次检测与选择，接入后在设置中管理模型、默认 Agent 和历史索引 |
| 06–11 项目会话 | `/argus-home.html`、`/argus-history.html#project`、`/argus-thread.html#projects` | `features/history`、`features/thread/search.ts`、`Manager.tsx`、`features/modes/Home.tsx` | 多 Agent 混排、项目与历史计数、偏好、预览、撤销、搜索与统一新建入口 |
| 12–19 模型调度 | `/argus-thread.html#models`、`/argus-modes.html#select`、`/argus-modes.html#batch-pool` | `features/thread/Manager.tsx`、`features/modes/ModelPicker.tsx`、`sessionPool.ts`、`poolScheduler.ts`、`ModelPool.tsx` | 在设置中管理模型目录与轮询池，先预览再占用、按负载轮询、结束释放、原样显示 429 |
| 20–28 对话审查 | `/argus-thread.html` | `features/thread/Chat.tsx`、`ThreadInbox.tsx`、`Changes.tsx`、`store.ts` | 当前问题就地选择、待处理、终端、差异、快捷提交与设置中的主题切换 |
| 29–34A 多 Agent | `/argus-modes.html#team-new`、`#team`、`#compare-new` | `features/modes/SessionModes.tsx`、`multi.tsx`、`Parallel.tsx` | 团队分工、主控提交、独立上下文、局部等待、证据与采纳 |
| 35–43 我的 Bot | `/argus-bot.html` | `features/bot/BotFlow.tsx`、`BotExamples.tsx`、`botPreferences.ts` | 创建时选择宿主和高级项，首页管理示例，发送时选执行者 |
| 44–51A 会话与工作区 | `/argus-bot.html#session`，51A 使用 `/argus-bot.html` | `features/bot/Reports.tsx`、`localIntake.ts`、`TaskSession.tsx` | 独立会话就地审批，一个 Bot 绑定一个项目，按问题分配 worktree |
| B01–B13 六单拆解 | `/argus-bot.html#six` | `features/bot/SixIssues.tsx`、`sixPlan.ts` | 对话追加、并行执行与自动补位、提前终止后按任务手动重试（B05D–B05G）、人工决定与 Git 交付，参见 `SixLive.tsx` |
| 52–62A 任务分发 | `/argus-bot.html`、`/argus-focus.html#mr` | `features/bot/Relay.tsx`、`dispatch.ts`、`relayLogic.ts`、`workerPool.ts`、`BotSummary.tsx` | 按标题分析、Bot 级并发排队、补问、追加、旧版审批失效、原会话续改、汇总 |
| F01–F13 专注调度 | `/argus-focus.html#overview` | `features/focus/queue.ts`、`Decisions.tsx`、`Overview.tsx`、`Review.tsx` | 按决定聚合、静默返回、范围授权、恢复第 42 行与草稿 |
| 63–69A 空间回收 | `/argus-space.html#history`、`#open` | `features/bot/Space.tsx`、`Reclaim.tsx`、`reclaimRules.ts` | 预检、仅归档、清理、跳过保护项和恢复 |
| [S01–S05 安全护栏](../design/SCREENS.md#m11) | 静态资料 | `design/screenshots` 与 `design/specs` | 保留既有画面与区域标注 |
| [P01–P08 设置中心](../design/SCREENS.md#m12) | P01–P07 使用 `/argus-thread.html#options`，P08 仅静态参考 | `components/shell/SettingsGear.tsx`、`features/settings/center.tsx`、`panes.tsx`、`AgentSettings.tsx` | 共用左下角入口，按关键词定位，跨分类保留草稿，取消或保存 |
| [C01–C20 聊天窗口](CHAT.md) | `/argus-thread.html#reply` | `components/chat/enterToSend.ts`、`features/thread/rich/MessageBody.tsx`、`Artifacts.tsx`、`LocalLinks.tsx`、`SourcePane.tsx`、`sourceSyntax.ts`、`services/openWith.ts` | 区分发送、换行和输入法选词，按需展开摘要与工具，在消息内预览，点击链接后保留草稿 |
| [H01–H01I 切换 Agent](CHAT.md#h01-快捷操作) | `/argus-thread.html#handoff`，H01G、H01H 使用 `/argus-thread.html` | `features/thread/handoff`、`features/thread/main.tsx` | 悬浮球与扇形菜单、切换弹窗、交接备注、原会话回看和额度耗尽时的配置入口 |
| [H02–H02K 快捷提交](CHAT.md#h02-快捷提交) | `/argus-thread.html#publish`，H02J 使用 `/argus-thread.html#handoff` | `features/thread/handoff`、`features/thread/main.tsx`、`features/thread/Chat.tsx` | 提交方式、目标分支、可选 rebase、工作区文件数、Agent 预检和生成提交说明 |

## 现阶段数据在哪里

| 范围 | 当前行为 | 接入真实服务时要保持的区别 |
| --- | --- | --- |
| 窗口 | Go 在 Windows 上承载前端资源，注入 Wails 运行时。浏览器显示带桌面背景的样机 | 原生窗口不嵌套样机。浏览器中的对话页用同源 iframe 模拟客户端区域，桌面直接打开工作台 |
| 连接和项目 | 接入、项目与偏好使用样例和浏览器本机存储。不同演练入口可以独立重置 | 区分探测到的可执行程序、认证状态、可用模型和授权的项目范围 |
| 设置 | `features/settings/preferences.ts` 管理本机偏好。`AgentSettings.tsx` 汇合 `agentProfile.ts`、`features/thread/store.ts` 和 `features/modes/poolPreferences.ts` 的草稿 | 「完成」应用更改。区分已接入的 Agent、每个 Agent 启用的模型、模型目录和轮询池。界面偏好不能代替 Agent 的真实认证和配置 |
| 会话 | `features/history/launchPreferences.ts` 读取工作模式与历史展开偏好。普通入口沿用已保存的选择，指定模式的演练可覆盖默认模式 | 以项目、Agent 及原生会话 ID 共同识别来源。先展示元数据，需要时读取消息。移动到项目列表不迁移或删除原始存储 |
| 模型 | 新会话预览和释放走本地算法。18 编辑 OpenCode 子 Agent 轮询池，不限模型会话数。38 在当前 Bot 空闲时调整任务数，53B 展示执行中的锁定。19 按 `replay.ts` 的固定时序回放一批任务 | 真正派发时才占用名额。HTTP 429 仅记录服务商响应，不干预后续调度。已有会话保持原归属 |
| 聊天与链接 | `features/thread/rich` 使用本地回复、图表和网站缩略图。浏览器与预置链接仅提示目标应用 | 真实链接只在用户点击后经 `services/openWith.ts` 交给 Windows 宿主的 [internal/openwith](../internal/openwith)。网页和 Markdown 各有一项偏好。会话内代码和脚本由 `rich/SourcePane.tsx` 只读显示，只用当前会话的文件内容，不访问磁盘 |
| 切换 Agent | `sourceAgentId` 表示会话来源，`agentId` 表示执行者，`botId` 和 `modelId` 分别表示角色与模型。C01 直接追问仍由 Claude Code 署名。独立演练的审批与普通工作台隔离 | 核验项目、实际工作区、分支、权限与模型状态。原生 Agent 会话 ID 不能跨提供方直接复用 |
| 快捷提交 | `handoff/publish.ts` 生成和预览同一条提示词，`main.tsx` 复用当前会话发送逻辑 | 工作区文件数仅供参考。由 Agent 预检、隔离改动、生成提交说明并报告结果。未得到真实执行结果时不可清空工作区状态 |
| Bot | 录入文件路径、选择 Markdown、按标题派发及授权可演练。支持读取用户主动选择的文件。粘贴路径需补选文件，不关联其他会话 | 文件名与文档内容不能证明会话身份。主控仅分发和收集。仅从该子 Agent 可用的模型池中分配，满载时排队。以子会话 ID、消息 ID、方案版本关联结果，避免重复派发与过时审批 |
| 专注与回收 | 并发、审批、终端、回收、Git 和结果回传均为演示状态 | 不允许根据界面快照直接执行删除。真实动作前重新检查工作区，并区分仅归档与清理工作树 |

## 核对设置与聊天的联动

从 C01 追问「复测脚本和报告放在哪？把本机和局域网的访问地址也发我」，在左下角打开设置，按 P04 指定 Chrome 和 VS Code，点击「完成」。回到原回复，核对 C12 和 C13 的应用名称，点击示例链接后草稿应保留。再问「演示失效后的链接」检查 C14 的禁用与复制操作。

交互细节见 [对话主窗口](CHAT.md)。网页和 Markdown 交给用户设置的外部应用，只有当前会话提供内容的代码文件才可在右侧只读预览。实际应用启动与错误提示按 [Windows 手册](WINDOWS.md) 另行验收。

## 下一轮开发起点

先以「接入 Agent → 选择项目 → 建立单个会话 → 回答问题 → 恢复会话」梳理前端需求、状态和接口设计。当前阶段使用前端 Mock，真实进程、后端协议与原生持久化单独评审。可将下段作为 Codex 的首项任务。

> 先读根目录 AGENTS.md、docs/HANDOFF.md 与 design/INTERACTIONS.md。对照 01、02、02A、04、07A、07G、09、09A、20、21 的原图和逐页标注，先提交需求、界面状态、接口契约和验收条件。覆盖未接入、等待选择、取消、断线与恢复。设计确认后再用前端 Mock 实现，区分来源 Agent 和当前执行者，等待时仅挂起发出请求的会话。保持 Windows 外观，不接入真实服务。
