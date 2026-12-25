# 工作台 V3 · WB-01 至 WB-05

[原型验收地图](129-workbench-v3.md) · [来源能力](130-board-status.md) · [OpenSpec](../openspec/changes/add-session-workbench/tasks.md)

## WB-01 · 存储和身份

真实工作区使用 codex.db 的版本 16，升级复用 profile.Upgrade 的整库备份、事务和恢复流程。15 → 16 仅增加 boards 和 board_members，旧库不生成演示台面。保存时使用 revision 核对，名称、手动视图和有序成员一起提交。删除只操作这两张表。Mock 端口在当前演练浏览器的 argus-mock-boards-v1 独立存储，仅接受模拟快照中的会话。

本地会话用 s/ 加会话 ID，原生索引与已绑定会话用 i/ 加现有 indexKey。复用 native_bindings，不复制正文。旧版 Codex 绑定升级时在会话事务里重写成员引用，取较早卡位。不可用引用仍可以从管理窗口移除。

| 宿主方法 | 主流程示例 |
|---|---|
| ListBoards() | 首次返回空数组，后续按创建顺序返回台面 |
| BoardCandidates() | 按宿主当前项目和会话范围返回轻量候选。前端按名称及项目筛选，避免重复拉取 |
| SaveBoard(board) | 创建传 `{"ID":"","Name":"产品研发","View":"auto","Revision":0,"Members":[]}`。用返回值中的 ID 和 Revision 更新，Members 传候选 Key 的有序数组 |
| DeleteBoard(id, revision) | 仅移除对应台面。原会话、同步配置和执行不受影响 |

UI 使用一条 SaveBoard 完成改名和关联变更。进入本地会话沿用原导航，索引由用户点击后交给 OpenIndexed 核验，无新授权端口。

## WB-02 · 轻量投影

ReadBoard(id, cursor) 是只读操作。首次传空字符串，Reset 为真时以 Upserts 替换全部，之后按 Key 应用 Removed 与 Upserts，保留 Cursor 做下一次读取。Revision 对应台面配置，Total 统计成员。宿主仅缓存当前台面的轻量卡片，无变化不传卡片。会话变动使用提交序号，原生索引变动与成员修改主动失效缓存。刷新台面不打开索引、加载历史或创建新进程。

Codex、OpenCode 普通 CLI 与 ACP、DSH、agy 和 ZCode 复用相同执行生命周期。只有原适配器支持的真实阻塞才进入答复流程，参考[可答复范围](130-board-status.md)。仅同步的索引会话显示「空闲」，仍保留来源。提交后阻止重复操作，回复写入管道或 resolved 时保持等待回执，直到同轮出现新的助手或工具进度，或明确结束。重启时根据原执行记录核对最后一轮，不恢复旧答复通道。

本地 Go 主流程通过 TestBoardMembership、TestLiveProfileUpgradeAndRestore 和 TestBoardTurnFlow。六条安装路径共用宿主测试数据，验证运行、提问、提交、继续、完成与单卡差量。这不代表六次真实模型调用。

## WB-03 · 入口与管理

真实和 Mock 共用工作台导航、表单、候选搜索和成员列表。按项目、Agent 或会话名搜索，显示跨台面关联提示。管理窗口允许改名、展开全部成员、取消勾选并保存，删除单独确认。空台面可从右上角管理。[WB-05.1](132-board-gallery.md) 起在全部台面页新建并进入详情，切换原会话仍使用各工作区已有导航。

## WB-04 · 自适应布局

使用 ResizeObserver 测量侧栏之外的逻辑尺寸，在工具栏与底部图例间计算双侧容量。完整卡高 154，紧凑卡最低 91，聚合卡高 158。手选模式允许滚动和缩放。成员顺序用于稳定卡位，等待起点只决定哪几条在聚合时单独显示。下钻和图例不改变总进度。使用 SVG 曲线与 CSS 动画，系统减少动画时保留线型与图标。

## WB-05 · 集中处理与上下文返回

点等待图例或其余待回复组打开按等待时长排序的列表。可搜会话、项目、问题与 Agent。回原会话沿用已有问题、许可和方案审批控件。用户主动选择并提交，任务继续执行后，返回列表提示下一条，不自动打开。保留每个台面的视图、缩放、滚动、分组和搜索位置。仅同步的会话在发起本地任务后原位更新。停止、失败、排队等在「其他」中保留细分原因。

## 截图与验证方法

[桌面主流程](../frontend/scripts/board-journey.mjs)调用一次性 [argus_capture 数据夹具](../internal/live/board_capture.go)，向专用空资料库写入演示会话。CI 的 Windows WebView2 使用 1340 × 836 逻辑视口。运行记录在对应 Actions 的 Argus-Windows-captures 附件中，文件名以 wb- 开头。发行版不包含采样方法、演示会话或调试端口。主路径记录 30 个画面，包括三次追加前的选择。另一份独立 Windows 资料库记录 pick6、sent、after，直接从六卡进入后答复，返回后为 2 / 3 / 1。

| 路径 | 核对项目 |
|---|---|
| start → new → empty → link | 创建产品研发，选择六个会话，发布计划也在日常工作 |
| board → twelve → thirty → work → sixty | 2/6、4/12、16/30，下钻保持 16/30，回总览后 26/60，等待 15 项 |
| queue → question → selected → sending → answered → next → updated | 第三行登录方案确认，首次无预选。等待回执后注入同轮进展。完成、进行、等待分别为 26、20、14 |
| manage → detach → removed → shared → delete | 当前台面解除一项后剩 59 个，原会话仍在日常工作，删除前另行确认 |

本地复核通过 Chromium 加载客户端 React 组件，以进程桥接同一 Go 服务和临时 SQLite。Windows 原生宿主以 Actions 记录为准。状态来自隔离夹具，原型中的跨 Agent 等待样本仅用于展示。不将此记录作为付费账号实测。

### 整窗回归

从侧栏跨项目新建会话时透传目标项目，核对两个项目的独立草稿。Codex 断开后，先确认原会话可自动恢复且发送按钮可用，再按一次 Enter，核对用户消息只出现一次并收到回复。

### 本地验证

[七组同尺寸原型与运行对照](evidence/wb-05/Argus-WB-05.pdf) · [完整画布](evidence/wb-05/board.png) · [大规模聚合](evidence/wb-05/sixty.png) · [返回与下一项](evidence/wb-05/next.png)

OpenSpec 严格校验、npm ci、npm run verify（32 项、13 个事件契约回放）与 go test -mod=readonly -count=1 ./... 通过。额外核对 TestIndexedBoardMemberBindsInPlace，索引打开前没有加载本地会话，绑定后保留相同卡位。运行图使用同时存在的 60 个样本，全局待处理数、其他项目、最近活动顺序和部分消息与分阶段的原型示例不同。

### WB-12 · 同步会话默认空闲

[画布空闲](evidence/wb-12/idle.png) · [列表空闲](evidence/wb-12/list.png) · [进行中](evidence/wb-12/running.png) · [已完成](evidence/wb-12/completed.png)

在临时 SQLite 中以隔离样例驱动本地 Go 服务和 Chromium 内的 React 客户端。6 个会话中，「登录接口联调」从索引关联到原线程绑定始终显示「空闲」和同步时间，完成数保持 1/6。本地轮次开始后，进行中从 2 增至 3，成功后完成数变为 2/6。画布与列表一致。未使用外部 Agent 账户。

OpenSpec 严格校验、前端 32 项主流程和 13 个事件回放、Go 主流程均通过。TestIndexedBoardMemberBindsInPlace 核对关联、绑定、运行、完成全程只更新同一个成员。
