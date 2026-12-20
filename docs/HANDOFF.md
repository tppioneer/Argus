# 按功能接手 Argus

## 从一个编号找到全部材料

以 **07C 批量移到项目列表** 为例。在 [设计索引](../design/index.html#07C) 找到确认图，在 [SCREENS.md](../design/SCREENS.md#m02) 查看操作路径。已有 `frontend/dist` 时运行 `npm run visual -- --id 07C --save`。测试会先演练进入项目与预览历史的步骤，仅对指定画面截图。状态与派生列表在 `features/history/useHistory.ts`、`threads.ts`，列表 UI 在 `SessionList.tsx`。若调整归属逻辑，同时检查撤销、搜索、侧栏计数与关闭历史索引后的行为。

## 模块地图

代码列均相对 `frontend/src`。11 个章节复用 6 个业务目录。测试文件在 `frontend/tests/visual/scenes/`，以操作链组织，因此部分画面的测试顺序与展示顺序不同。

| 原型章节 | 从哪里打开 | 主要实现 | 验收重点 |
| --- | --- | --- | --- |
| 01–05 首次接入 | `/argus-modes.html#onboard` | `features/modes/DirectSetup.tsx`、`SetupShell.tsx` | 检测卡片、选择范围、登录态、默认项与模型列表 |
| 06–11 项目会话 | `/argus-home.html`、`/argus-history.html#project`、`/argus-thread.html#projects` | `features/history`、`features/thread/search.ts`、`Manager.tsx`、`features/modes/Home.tsx` | 多 Agent 混排、移出历史、预览、撤销、项目搜索与新建 |
| 12–19 模型调度 | `/argus-thread.html#models`、`/argus-modes.html#select` | `features/modes/ModelPicker.tsx`、`sessionPool.ts`、`poolScheduler.ts`、`ModelPool.tsx` | 先预览再占用、按负载轮询、结束释放、限流后切换 |
| 20–28 对话审查 | `/argus-thread.html` | `features/thread/Chat.tsx`、`ThreadInbox.tsx`、`Changes.tsx`、`store.ts` | 当前问题就地选择、待处理、终端、差异、提交范围与主题 |
| 29–34A 多 Agent | `/argus-modes.html#team-new`、`#compare-new` | `features/modes/SessionModes.tsx`、`multi.tsx`、`Parallel.tsx` | 分工、独立上下文、局部等待、证据与采纳 |
| 35–43 我的 Bot | `/argus-bot.html` | `features/bot/BotFlow.tsx`、`BotExamples.tsx`、`botPreferences.ts` | 创建时选择宿主和高级项，首页管理示例，发送时选执行者 |
| 44–51 本地报告 | `/argus-bot.html#session` | `features/bot/Reports.tsx`、`localIntake.ts`、`TaskSession.tsx` | 识别多路径，来源会话匹配，分开处理外部 Markdown |
| 52–62A 任务分发 | `/argus-bot.html`、`/argus-focus.html#mr` | `features/bot/Relay.tsx`、`dispatch.ts`、`relayLogic.ts`、`BotSummary.tsx` | 按标题分析、补问、追加、旧版审批失效、原会话续改、汇总 |
| F01–F13 专注调度 | `/argus-focus.html#overview` | `features/focus/queue.ts`、`Decisions.tsx`、`Overview.tsx`、`Review.tsx` | 按决定聚合、静默返回、范围授权、恢复第 42 行与草稿 |
| 63–69A 空间回收 | `/argus-space.html#history` | `features/bot/Space.tsx`、`Reclaim.tsx`、`reclaimRules.ts` | 预检、仅归档、清理、跳过保护项和恢复 |
| [S01–S05 安全护栏](GUARDRAILS.md) | `/argus-guardrails.html#sensitive` | `features/guardrails`、`features/modes/sessionPool.ts`、`features/bot/guardedRoutes.ts` | 标准配置关闭、受限外发、普通目录、附件和跨仓汇总 |

## 现阶段数据在哪里

| 范围 | 当前行为 | 接入真实服务时要保持的区别 |
| --- | --- | --- |
| 窗口 | Go 在 Windows 上承载前端资源，注入 Wails 运行时。浏览器显示带桌面背景的样机 | 原生窗口不嵌套样机。浏览器中的对话页用同源 iframe 模拟客户端区域，桌面直接打开工作台 |
| 连接和项目 | 接入、项目与偏好使用样例和浏览器本机存储。不同演练入口可以独立重置 | 区分探测到的可执行程序、认证状态、可用模型和授权的项目范围 |
| 会话 | 项目列表、历史预览、搜索已可操作。排序与过滤基于模拟记录 | 以项目、Agent 及原生会话 ID 共同识别来源。先展示元数据，需要时读取消息。移动到项目列表不迁移或删除原始存储 |
| 模型 | 新会话预览和释放走本地算法。18、19 的派发记录使用 `replay.ts` 固定时序 | 真正派发时才占用名额。请求级限流由适配层报告。已有会话保持原归属 |
| Bot | 录入文件路径、选择 Markdown、按标题派发及授权可演练。支持读取用户主动选择的文件。只粘贴路径时匹配已知报告 | 普通文本和文档内容不能证明会话身份。主控仅分发和收集。以子会话 ID、消息 ID、方案版本关联结果，避免重复派发与过时审批 |
| 专注与回收 | 并发、审批、终端、回收、Git 和结果回传均为演示状态 | 不允许根据界面快照直接执行删除。真实动作前重新检查工作区，并区分仅归档与清理工作树 |

## 下一轮建议的第一项开发任务

建议先让「已安装 Agent → 选择项目 → 真正创建一个独立会话 → 回答一次选择题 → 重启并恢复」跑通。先保留可重放的界面数据，逐段增加 Go 服务与前端适配器。这个范围能检验真实进程生命周期、身份映射、流式输出和等待用户输入的协议。多 Agent 并发与 Bot 在此基础上复用同一条会话链路。

可直接把下面一段交给 Codex，作为下一轮任务起点。

> 先读根目录 AGENTS.md、docs/HANDOFF.md 与 design/INTERACTIONS.md。查看 01、02、02A、04、07A、09、20、21。先核实已安装 Agent 的本地接口及版本能力，选择一个适配器实现首条独立会话路径。把真实交互与固定样例分开。用户未确认时只挂起对应请求，取消、断线和重启后的状态要可解释。保持现有 Windows 外观，补足适配层与恢复测试，运行相关视觉场景。汇报实际验证的平台、已接通范围与尚未实现的部分。
