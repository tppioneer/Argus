# 按功能接手 Argus

## 从一个编号找到全部材料

以 **07C 批量移到项目列表** 为例。在 [设计索引](../design/index.html#07C) 找到确认图，在 [SCREENS.md](../design/SCREENS.md#m02) 查看操作路径。已有 `frontend/dist` 时运行 `npm run visual -- --id 07C --save`。测试会先演练进入项目与预览历史的步骤，仅对指定画面截图。状态与派生列表在 `features/history/useHistory.ts`、`threads.ts`，列表 UI 在 `SessionList.tsx`。若调整归属逻辑，同时检查撤销、搜索、侧栏计数与关闭历史索引后的行为。

## 模块地图

代码列均相对 `frontend/src`。14 个章节复用 7 个业务目录。测试文件在 `frontend/tests/visual/scenes/`，以操作链组织，因此部分画面的测试顺序与展示顺序不同。

| 原型章节 | 从哪里打开 | 主要实现 | 验收重点 |
| --- | --- | --- | --- |
| 01–05 首次接入 | `/argus-modes.html#onboard` | `features/modes/DirectSetup.tsx`、`SetupShell.tsx`、`features/settings/AgentSettings.tsx` | 首次检测与选择，接入后在设置中管理模型、默认 Agent 和历史索引 |
| 06–11 项目会话 | `/argus-home.html`、`/argus-history.html#project`、`/argus-thread.html#projects` | `features/history`、`features/thread/search.ts`、`Manager.tsx`、`features/modes/Home.tsx` | 多 Agent 混排、移出历史、预览、撤销、项目搜索与新建 |
| 12–19 模型调度 | `/argus-thread.html#models`、`/argus-modes.html#select`、`/argus-modes.html#batch-pool` | `features/thread/Manager.tsx`、`features/modes/ModelPicker.tsx`、`sessionPool.ts`、`poolScheduler.ts`、`ModelPool.tsx` | 在设置中管理模型目录与轮询池，先预览再占用、按负载轮询、结束释放、限流后切换 |
| 20–28 对话审查 | `/argus-thread.html` | `features/thread/Chat.tsx`、`ThreadInbox.tsx`、`Changes.tsx`、`store.ts` | 当前问题就地选择、待处理、终端、差异、快捷提交与设置中的主题切换 |
| 29–34A 多 Agent | `/argus-modes.html#team-new`、`#compare-new` | `features/modes/SessionModes.tsx`、`multi.tsx`、`Parallel.tsx` | 分工、独立上下文、局部等待、证据与采纳 |
| 35–43 我的 Bot | `/argus-bot.html` | `features/bot/BotFlow.tsx`、`BotExamples.tsx`、`botPreferences.ts` | 创建时选择宿主和高级项，首页管理示例，发送时选执行者 |
| 44–51 本地报告 | `/argus-bot.html#session` | `features/bot/Reports.tsx`、`localIntake.ts`、`TaskSession.tsx` | 识别多路径，来源会话匹配，分开处理外部 Markdown |
| 52–62A 任务分发 | `/argus-bot.html`、`/argus-focus.html#mr` | `features/bot/Relay.tsx`、`dispatch.ts`、`relayLogic.ts`、`BotSummary.tsx` | 按标题分析、补问、追加、旧版审批失效、原会话续改、汇总 |
| F01–F13 专注调度 | `/argus-focus.html#overview` | `features/focus/queue.ts`、`Decisions.tsx`、`Overview.tsx`、`Review.tsx` | 按决定聚合、静默返回、范围授权、恢复第 42 行与草稿 |
| 63–69A 空间回收 | `/argus-space.html#history` | `features/bot/Space.tsx`、`Reclaim.tsx`、`reclaimRules.ts` | 预检、仅归档、清理、跳过保护项和恢复 |
| [S01–S05 安全护栏](GUARDRAILS.md) | `/argus-guardrails.html#sensitive` | `features/guardrails`、`features/modes/sessionPool.ts`、`features/bot/guardedRoutes.ts` | 标准配置关闭、受限外发、普通目录、附件和跨仓汇总 |
| [P01–P08 设置中心](../design/SCREENS.md#m12) | `/argus-thread.html#options`，P08 从 S01 打开设置 | `components/shell/SettingsGear.tsx`、`features/settings/center.tsx`、`panes.tsx`、`AgentSettings.tsx` | 共用左下角入口，按关键词定位，跨分类保留草稿，取消或保存，企业策略只读 |
| [C01–C20 聊天窗口](CHAT.md) | `/argus-thread.html#reply` | `components/chat/enterToSend.ts`、`features/thread/rich/MessageBody.tsx`、`Artifacts.tsx`、`LocalLinks.tsx`、`SourcePane.tsx`、`sourceSyntax.ts`、`services/openWith.ts` | 区分发送、换行和输入法选词，按需展开摘要与工具，在消息内预览，点击链接后保留草稿 |
| [H01–H01F 切换 Agent](CHAT.md#h01-快捷操作) | `/argus-thread.html#handoff` | `features/thread/handoff`、`features/thread/main.tsx` | 悬浮球与扇形菜单、切换弹窗、交接备注、原会话回看和额度耗尽时的配置入口 |
| [H02–H02J 快捷提交](CHAT.md#h02-快捷提交) | `/argus-thread.html#publish` | `features/thread/handoff`、`features/thread/main.tsx`、`features/thread/Chat.tsx` | 提交方式、目标分支、可选 rebase、工作区文件数、Agent 预检和生成提交说明 |

## 现阶段数据在哪里

| 范围 | 当前行为 | 接入真实服务时要保持的区别 |
| --- | --- | --- |
| 窗口 | Go 在 Windows 上承载前端资源，注入 Wails 运行时。浏览器显示带桌面背景的样机 | 原生窗口不嵌套样机。浏览器中的对话页用同源 iframe 模拟客户端区域，桌面直接打开工作台 |
| 连接和项目 | 接入、项目与偏好使用样例和浏览器本机存储。不同演练入口可以独立重置 | 区分探测到的可执行程序、认证状态、可用模型和授权的项目范围 |
| 设置 | `features/settings/preferences.ts` 管理本机偏好。`AgentSettings.tsx` 汇合 `agentProfile.ts`、`features/thread/store.ts` 和 `features/modes/poolPreferences.ts` 的草稿 | 「完成」应用更改。区分已接入的 Agent、每个 Agent 启用的模型、模型目录和轮询池。界面偏好不能代替 Agent 的真实认证和配置 |
| 会话 | 项目列表、历史预览、搜索已可操作。排序与过滤基于模拟记录 | 以项目、Agent 及原生会话 ID 共同识别来源。先展示元数据，需要时读取消息。移动到项目列表不迁移或删除原始存储 |
| 模型 | 新会话预览和释放走本地算法。18 编辑 OpenCode 子 Agent 轮询池。19 按 `replay.ts` 的固定时序回放一批任务 | 真正派发时才占用名额。请求级限流由适配层报告。已有会话保持原归属 |
| 聊天与链接 | `features/thread/rich` 使用本地回复、图表和网站缩略图。浏览器与预置链接仅提示目标应用 | 真实链接只在用户点击后经 `services/openWith.ts` 交给 Windows 宿主的 [internal/openwith](../internal/openwith)。网页和 Markdown 各有一项偏好。会话内代码和脚本由 `rich/SourcePane.tsx` 只读显示，只用当前会话的文件内容，不访问磁盘 |
| 切换 Agent | 普通工作台与 H01、H02 共用动作。交接卡绑定原会话和目标会话 | 核验项目、实际工作区、分支、权限与模型状态。原生 Agent 会话 ID 不能跨提供方直接复用 |
| 快捷提交 | `handoff/publish.ts` 生成和预览同一条提示词，`main.tsx` 复用当前会话发送逻辑 | 工作区文件数仅供参考。由 Agent 预检、隔离改动、生成提交说明并报告结果。未得到真实执行结果时不可清空工作区状态 |
| Bot | 录入文件路径、选择 Markdown、按标题派发及授权可演练。支持读取用户主动选择的文件。只粘贴路径时匹配已知报告 | 普通文本和文档内容不能证明会话身份。主控仅分发和收集。以子会话 ID、消息 ID、方案版本关联结果，避免重复派发与过时审批 |
| 专注与回收 | 并发、审批、终端、回收、Git 和结果回传均为演示状态 | 不允许根据界面快照直接执行删除。真实动作前重新检查工作区，并区分仅归档与清理工作树 |

## 核对设置与聊天的联动

从 C01 追问「复测脚本和报告放在哪？把本机和局域网的访问地址也发我」，在左下角打开设置，按 P04 指定 Chrome 和 VS Code，点击「完成」。回到原回复，核对 C12 和 C13 的应用名称，点击示例链接后草稿应保留。再问「演示失效后的链接」检查 C14 的禁用与复制操作。

视觉复现顺序见 `12-preferences.mjs` 到 `17-publish.mjs`。从仓库根目录运行 `node scripts/windows/open-contract.mjs` 核对模拟调用。真实应用检测、启动与错误提示按 [Windows 手册](WINDOWS.md) 在实机上另验。

## 下一轮建议的第一项开发任务

建议先让「已安装 Agent → 选择项目 → 真正创建一个独立会话 → 回答一次选择题 → 重启并恢复」跑通。先保留可重放的界面数据，逐段增加 Go 服务与前端适配器。这个范围能检验真实进程生命周期、身份映射、流式输出和等待用户输入的协议。多 Agent 并发与 Bot 在此基础上复用同一条会话链路。

可直接把下面一段交给 Codex，作为下一轮任务起点。

> 先读根目录 AGENTS.md、docs/HANDOFF.md 与 design/INTERACTIONS.md。查看 01、02、02A、04、07A、09、20、21。先核实已安装 Agent 的本地接口及版本能力，选择一个适配器实现首条独立会话路径。把真实交互与固定样例分开。用户未确认时只挂起对应请求，取消、断线和重启后的状态要可解释。保持现有 Windows 外观，补足适配层与恢复测试，运行相关视觉场景。汇报实际验证的平台、已接通范围与尚未实现的部分。
