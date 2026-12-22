# Windows 工作台还原

[OpenSpec](../openspec/changes/restore-windows-workbench/specs/shared-workbench/spec.md) · [原型](https://github.com/tppioneer/Argus/tree/abe1d6dc958806c1889facd8651ba93fe02df9d7/design) · [权限及场景修订](64-viewshot-v2-review.md)

按序实施，版本号为预留，交付以对应 GitHub Pre-release 和成功的 Windows 运行记录为准。差异列沿用 .78 审查编号，与文档 64 中的 UI 编号独立。团队协作、并行对比、外部 MR 检视另排。设置沿用 AG-12。

| 工单 | 模块 | 差异 | 原型 | 交付范围 | 体验版 |
|---|---|---|---|---|---|
| UI-RE-01 | 工作台框架 | 03、07 | 06、09、20 | 共用侧栏导航、页面标题、身份和主题变量，统一紧凑窗口与滚动容器 | [0.6.0.79](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.79) |
| UI-RE-02 | 首次启动与接入 | 01、02 | 01–06 | 真实首启使用设备探测、卡片选择和保存，模拟演练明确标记 | [0.6.0.80](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.80) |
| UI-RE-03 | 项目与历史 | 03、04 | 07–08、10、11 | 复用项目列表、来源、历史预览和筛选，统一个人入口 | [0.6.0.81](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.81) |
| UI-RE-04 | 新会话与输入区 | 05、06、08 | 09、09A、14–19 | 共用新建布局、图标、预计模型和自动分配预览，明确隔离方式 | [0.6.0.82](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.82) |
| UI-RE-05 | 对话内容与引用 | 07、09、11–13 | 20、C01–C16 | 统一消息、工具摘要、代码与图文展示，保留来源和链接动作 | [0.6.0.83](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.83) |
| UI-RE-06 | 待处理与专注 | 10、17、23 | 20–23、F01–F13 | 独立待处理页、已处理、详情、返回位置、后台任务和专注入口 | [0.6.0.84](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.84) |
| UI-RE-07 | 代码和验证 | 14–16 | 23–25、C17–C20 | 共用源文件与差异标签、变更统计、只读验证输出和放大入口 | [0.6.0.85](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.85) |
| UI-RE-08 | 交接与提交 | 18–20 | H01–H02K、26 | 统一悬浮球避让、交接目标与 Git 动作配置 | [0.6.0.86](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.86) |
| UI-RE-09 | 我的 Bot 与任务 | 21、22、23 | 35–61、B01–B13 | 共用创建、示例、阶段导航、任务进度和结果卡，保留真实授权 | [0.6.0.87](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.87) |
| UI-RE-10 | 回收归档与复验 | 24 | 63–69A | 统一回收统计、筛选、归档浏览、恢复和分项目复核 | [0.6.0.88](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.88) |

## 验收

每项先核对原型标注、操作与能力，再复用组件，检查 Mock 和本机主流程。Windows CI 使用独立用户目录、官方 CLI 和本机回环模型。运行截图与左右对照图随该工单发布，不进入安装包。左为固定原型，右为本次运行，数据、可用操作和窗口大小可能不同。对照图用于人工复核，不代表逐像素相同或外部服务已验收。原设备的 DPI 和账号场景另验。

## 实施记录

### UI-RE-01

导航顺序、置顶会话的项目行、添加项目、归档和个人资料入口共用 WorkbenchRail 与 ProjectRow。新建和切换项目仍由各自数据源处理。标题栏 46、项目栏 266、导航 37、会话 33 CSS 像素沿用基线令牌，紧凑状态按容器收窄。发布脚本接受 UI-RE 编号并校验两张图片的摘要。

[Windows 截图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.79/Windows.png) · [对照图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.79/Comparison.png)

### UI-RE-02

共用 SetupFrame，桌面首次进入本机发现，选择顺序确定默认入口，程序发现与登录、协议核验分开。仅保存来源与入口 ID，不读取凭据。Windows 场景先验证真实卡片，再显式进入 Mock 验收模拟流程。

[Windows 截图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.80/Windows.png) · [对照图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.80/Comparison.png)

### UI-RE-03

项目行打开共用 ProjectTable，右侧加号保留新建。搜索标题和消息、按 Agent 过滤、置顶、历史多选移入与只读抽屉均使用原会话 ID。完整会话由显式操作打开，不从预览自动恢复。

[Windows 截图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.81/Windows.png) · [对照图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.81/Comparison.png)

### UI-RE-04

共用 DraftHeader 和 AllocationSummary，展示选择的执行者、模型与负载。按 FIX-14，首发直接提交，隔离选项提前至输入框下方，轮询满载时直接排队。独立 Codex 的可修改会话使用服务端生成的分支名，批准修改后再建工作树，沿用现有路径和清理核对。

[Windows 截图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.82/Windows.png) · [对照图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.82/Comparison.png)

### UI-RE-05

共享 Speaker、ToolTrace 与 Markdown 围栏展示，统一气泡和工具活动。流程图在线程中离线排版，仅作为静态图片呈现。图表、代码与图像不依赖模拟结论。工具调用和工作摘要只展示实际消息提供的内容。

[Windows 截图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.83/Windows.png) · [对照图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.83/Comparison.png)

### UI-RE-06

待处理中心复用分栏和状态切换，工作台保留原会话位置与输入选区。后台任务从会话执行、排队及等待状态生成。已处理仅展示宿主已持久化的答复。标题栏与设置共享专注时机。

[Windows 截图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.84/Windows.png) · [对照图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.84/Comparison.png)

### UI-RE-07

差异、只读代码和验证输出共用标签栏，按当前版本计算增删行，变更列表可切换文件和版本，标记已查看按命令独立保存。代码读取该版本的修改后快照，消息中的普通引用仍走宿主核验。

[Windows 截图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.85/Windows.png) · [对照图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.85/Comparison.png)

### UI-RE-08

悬浮球在审阅时避让。切换 Agent 复用新会话与已有会话标签，已有目标在点选和发送时按版本核对；共享 git push 和 git mr 选项卡，保留 Ctrl 重配、目标分支、同步、提示词预览及保存行为。

[Windows 截图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.86/Windows.png) · [对照图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.86/Comparison.png)

### UI-RE-09

共用 Bot 头像、问候和示例组件，把任务输入框移至示例上方，卡片只追加草稿并可编辑。新建时展示项目、宿主和高级角色，任务区按实际批次显示阶段与进度，执行者和授权仍由宿主核验。真实主控支持 Codex，不伪造其他接入。

[Windows 截图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.87/Windows.png) · [对照图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.87/Comparison.png)

### UI-RE-10

两个数据源共用回收页、统计横幅和工作区行，按来源筛选、查看占用与保护原因，归档默认保留文件，清理前重新核对。已归档支持打开来源和恢复。复验时统一阶段条、工作模式栏和输入区位置，未开放的模式只作预留。

[Windows 截图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.88/Windows.png) · [对照图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.88/Comparison.png)

### 整体验收包

UI-RE-10 增附 [Argus-UI-Review.zip](https://github.com/tppioneer/Argus/releases/download/v0.6.0.88/Argus-UI-Review.zip)。每个目录包含同一次 Windows 构建的本机工作区、Mock、冻结对照原型和原型左右对照图。各次工单的两张原始证据图仍单独保留。统一按场景比较，区分有真实安装的项目和演示数据。回收核对对话框默认聚焦返回，取消任务预览时在绘制前还原草稿选区。

逐图复查补充了提交表单的当前与目标分支、同步开关、文件计数、展开预览和 Ctrl 说明，共用 DeliveryFields。重新采集聊天中由测试模型返回的数值图表。Windows 截图优先使用 1340 × 836 的原型窗口，托管桌面没有该模式时按实际工作区收窄。采集完成恢复临时显示模式。
