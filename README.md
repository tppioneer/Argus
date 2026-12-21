# Argus · Windows · viewshot-v2

[六单拆解与交付](design/SCREENS.md#m08) · [新版交互](design/INTERACTIONS.md#m07) · [创建 Bot](design/screenshots/35-bot-create.png) · [独立会话](design/screenshots/44-relay-session.png) · [同项目并行修改](design/screenshots/50-parallel-worktrees.png) · [查看工作区](design/screenshots/51-task-worktree.png) · [跨对话查询](design/screenshots/54-bot-question.png)

本分支为设计演练。一个 Bot 绑定一个项目，可在不同对话中跟进该项目的任务，每个执行任务开始修改时分配独立的模拟 worktree。

**[Bot 并发设置](design/screenshots/38-bot-switch.png)**　点击 Bot 名称调整并发任务数（1–8，默认 3）。[执行中锁定](design/screenshots/53B-bot-limit-locked.png)，空闲后可改。模型不设会话数上限，服务商返回的 HTTP 429 仅在[调度记录](design/screenshots/19-log.png)中展示。

**输入框上方的确认卡**　[当前会话](design/screenshots/20-chat.png)、[并行对比](design/screenshots/32A-compare-record.png)、[独立会话](design/screenshots/44-relay-session.png)和 [Bot 业务决定](design/screenshots/B08-six-followup.png)在滚动消息时保留确认区。展开文件记录后可对照侧栏、正文和文件变更区的滚动条。以下两张为 Windows Chromium 开启滚动条后的 1280 × 720 实测图，分别展示[浅色](design/reviews/session-dock/scroll-light.png)和[深色](design/reviews/session-dock/scroll-dark.png)效果。

**独立会话与归档**　[只读分析](design/screenshots/44A-read-only.png)直接给出结论。需要写入时才能[确认方案](design/screenshots/44-relay-session.png)，也可[拒绝修改](design/screenshots/44B-declined.png)。[归档默认保留文件](design/screenshots/64-space-list.png)，勾选清理后先[核对工作区](design/screenshots/66A-space-confirm.png)。

**从 6 张问题单到 Git 交付**　打开[离线原型](design/prototypes/Argus-Windows.html)，选择「六张问题单 · 智能拆解」。发送目标，查看方案，试着拆开订单任务并派发。在对话框选择「追加两单」，推进演示，观察 #1057 在出现空位后自动开始，再回答两项业务问题。验证完成后可按分支检视、提交、推送并创建 MR。

**手动重试**　从离线原型直接选择「提前终止 · 手动重试」，也可在六单派发后打开 #1052，点「模拟提前终止」。在[任务卡片](design/screenshots/B05D-six-stopped.png)点「重试」，也可以[告诉小汐重试 #1052](design/screenshots/B05E-six-retry-chat.png)。名额已满时先[排队](design/screenshots/B05F-six-retry-queue.png)，空出名额后[在原工作区继续](design/screenshots/B05G-six-retry-run.png)。

[核对依据](design/screenshots/B02-six-analysis.png) · [初版方案](design/screenshots/B03-six-plan.png) · [调整分组](design/screenshots/B04-six-revision.png) · [并行执行](design/screenshots/B05-six-dispatch.png) · [追加任务](design/screenshots/B05A-six-append.png) · [并发补位](design/screenshots/B05B-six-refill.png) · [继续对话](design/screenshots/B05C-six-chat.png) · [业务决策](design/screenshots/B07-six-decision.png) · [Git 交付](design/screenshots/B10-six-delivery.png) · [MR 回执](design/screenshots/B13-six-published.png)

演练使用固定样例模拟 Agent 判断、验证与 MR，未连接线上问题单或真实仓库。以下版本资料保留原始设计基线。

以 Windows 最新确认稿为基础的设计工程。包含 14 个功能章节、182 个界面状态及同编号的前端标注、严格 TypeScript 源码、Windows 桌面宿主、组件库、视觉基准和验收脚本。

**先解压整个文件夹。** 只需浏览设计时，双击 [design/index.html](design/index.html) 即可搜索编号和标题。图集支持方向键切换画面，点击图片打开 2 倍原图。点「查看标注」可以选中区域，读取位置和尺寸，下载该画面的 JSON。右上角可打开随包保存的 [离线交互原型](design/prototypes/Argus-Windows.html)。这两份文件无需安装 Node 或 Go。

要交给 Codex 开发时，直接打开含本文件和 `go.mod` 的整个目录，保留隐藏文件。让 Codex 先读 [AGENTS.md](AGENTS.md) 和 [模块交接表](docs/HANDOFF.md)。后者附有一条可直接使用的下一轮任务示例。

**[V0.0.1 收口清单](docs/V0.0.1.md)**　[手机图册 · 11 张新增画面和 2 张小窗口](design/reviews/V0.0.1/Argus-V0.0.1-Mobile.pdf) · [182 个界面状态](design/SCREENS.md) · [标注格式](design/specs/README.md) · [10 张模拟客户区截图](design/client/README.md)

首次交接可从 [30A 团队提交配置](design/index.html#30A) 开始。对照 [原图](design/screenshots/30A-team-publish.png) 和 [30A.json](design/specs/30A.json)，按其中的操作说明和源码入口定位组件，再看 30B 的主控回执。开发前先确定设计和验收条件，接入后端前使用前端 Mock。

旧版 `9a65177` 的 34 张原型仅供追溯上轮改动，保留[手机图册](design/reviews/9a65177/Argus-Viewshot-Mobile.pdf)和[高清图册](design/reviews/9a65177/Argus-Viewshot.pdf)。

[设计索引预览](docs/gallery.png) · [交付时的逐页回归结果](docs/visual-report.html)

## 启动开发界面

在项目根目录使用 PowerShell。需要 Node.js 22.14 及以上、npm，首次安装依赖需要联网。浏览器预览仅用于开发。

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

以终端打印的本机地址为准。Vite 默认使用 `http://127.0.0.1:5173`。

| 路径 | 打开的内容 |
| --- | --- |
| `/` | 首次接入，从扫描已安装 Agent 的演示开始 |
| `/guide.html` | 搜索 182 张参考图，查看标注和原图。常规画面可从「进入演练」打开相应操作起点 |
| `/catalog.html` | 11 个基础组件的明暗主题、键盘、授权与反馈示例 |
| `/argus-history.html#project` | 07A 同项目跨 Agent 会话、历史筛选与移入项目列表 |
| `/argus-modes.html#select` | 09 新建会话，选择工作模式与模型 |
| `/argus-thread.html` | 20 回答当前会话的问题后，悬浮球与文件变更面板可共用提交配置（21、26） |
| `/argus-thread.html#options` | 27 设置 → 常规，切换分类查看通知、Agent 与模型、项目与会话等 |
| `/argus-thread.html#reply` | C01 从「优化首页加载性能」查看回复、切换结果和追问链接 |
| `/argus-thread.html#handoff` | H01 独立演练。Codex 套餐额度用尽后，悬停右侧圆球，通过扇形菜单切换 Agent，或先保存提交配置 |
| `/argus-thread.html#publish` | [H02 快捷提交](docs/CHAT.md#h02-快捷提交)。选择 git push 或企业 git mr、目标分支和可选的提交前同步。单击向当前会话发送提示词，Agent 预检并生成提交说明。Ctrl + 鼠标左键重新配置 |
| `/argus-bot.html#six` | 六单演练 · 确认拆解 → 对话追加两单 → 并行执行与自动补位 → 处理业务决定 → 核对分支并交付 |
| `/argus-bot.html` | Bot 创建、按标题分析、逐项授权与同项目并行修改 |
| `/argus-focus.html#overview` | 并发概览和需要用户决定的事项 |
| `/argus-space.html#history` | 从历史任务进入工作区回收 |
| `/argus-modes.html#team` | 30 团队协作，主控输入区下方点「提交代码」进入 30A，主控接收请求见 30B |

**[设置中心](design/SCREENS.md#m12)**　从左下角齿轮进入。「Agent 与模型」统一管理接入与详情（04、05、P02）、模型目录（12、13）和轮询池（18）。「常规」下的「默认打开方式」可为网页和 Markdown 分别指定 Chrome 和 VS Code，初始都跟随 Windows（27、P04）。

**[聊天窗口](design/SCREENS.md#m13)**　Enter 发送，Shift + Enter 换行。消息内可查看代码、图表、图片、流程图和网页缩略图。点击会话内代码文件，在右侧只读查看带行号和语法高亮的源码。网页和 Markdown 仍由外部应用打开。可在 C01 输入「只发链接就好」或「演示失效后的链接」。更多示例见 [对话主窗口](docs/CHAT.md)。

**[会话快捷操作](design/SCREENS.md#m14)**　在「接入 GitHub 登录」确认账号关联方式后，悬停右侧圆球。上半圆切换 Agent，下半圆提交代码。首次选择 git push 或企业 git mr、目标分支与可选的 rebase，之后单击即可向当前会话发送提示词。Ctrl + 鼠标左键点球心或下半圆重新配置。通过右上角「更多操作」可单独演练额度用尽与共享工作区提交，再返回原工作台。

[会话代码预览](design/screenshots/C17-source-tsx.png) · [切换到已有会话](design/screenshots/H01C-existing.png) · [预览提交提示词](design/screenshots/H02E-prompt.png) · [共享工作区的回复](design/screenshots/H02G-request.png)

**安全护栏默认关闭。** 部署模式在首次启动前确定并保持不变。本版只在默认关闭版本上做常规验证，S01–S05、P08 沿用静态资料。参阅[部署与判定规则](docs/GUARDRAILS.md)。

编号表示交互过程中的画面，多个状态可以共用入口。完整路径见 [182 个界面状态](design/SCREENS.md)。运行中的界面由 React 组件渲染。原图只供设计查阅与测试，未打入桌面程序。

## 编译 Windows 桌面版

关闭开发服务器后，在项目根目录运行。需要 Go 1.26+、PowerShell 和 WebView2 Runtime。脚本会安装锁定的依赖、构建前端、验证资源并生成带图标的 Windows GUI 程序。

```powershell
.\scripts\windows\build.ps1
.\build\windows\Argus.exe
```

默认目标是 Windows x64。ARM64 使用 `-Arch arm64`。详见 [Windows 构建与实机验收](docs/WINDOWS.md)。压缩包交付源工程，不包含已签名程序、安装器、依赖缓存或用户数据。

## 运行验收

在 `frontend` 目录安装过依赖后，首次运行 Playwright 需要下载 Chromium。日常改动可先运行以下命令。

```powershell
npm.cmd run browser:install
npm.cmd test
npm.cmd run build
npm.cmd run test:ui
npm.cmd run visual -- --id 07A,07B --save
```

- `npm run check` 依次执行单测、构建、交互检查和代表画面的比对。
- `npm run verify` 比对 176 张常规基准图，另 6 张只校验文件。单独运行 `npm run visual` 读取已有 `dist`，所以改源码后应先构建。
- `npm run client:check` 对比 07A、30 的 10 张模拟客户区截图与关键控件坐标。
- 在 `frontend/test-results/visual/index.html` 查看结果。失败的页面自动保留实测图和差异图。使用 `--save` 可同时保留通过的页面。

原图使用 Chromium 在固定渲染环境下截取。Windows 字体、缩放与 WebView2 版本会影响像素对比。验收条件与交付时的实测结果见 [验证记录](docs/VALIDATION.md)。

## 设计与源码

| 文件或目录 | 内容 |
| --- | --- |
| [design/DESIGN.md](design/DESIGN.md) · [tokens.json](design/tokens.json) | 97 个设计变量，包含布局、颜色、字体、圆角、阴影和主题 |
| [design/INTERACTIONS.md](design/INTERACTIONS.md) | 主路径与分支、确认范围、阻塞与返回、错误和撤销约定 |
| [design/assets](design/assets/README.md) | Argus 图标、Agent 标志、可变字体和第三方许可 |
| [frontend/src](frontend/src) | 入口、Windows 外壳、组件库、七个业务目录和宿主适配层 |
| [frontend/tests](frontend/tests) | 交互断言、视觉场景、报告生成与部分单元测试。其余单元测试与源码同目录 |
| [main_windows.go](main_windows.go) · [internal/webui](internal/webui) · [internal/openwith](internal/openwith) | Wails v3 窗口、内嵌资源、运行时桥接与外部应用调用 |
| [.github/workflows/windows.yml](.github/workflows/windows.yml) | Windows 上安装、构建、行为测试、桌面编译和资源校验的 CI 配置 |

## V0.0.1 的边界

现在可以操作界面、验证交互和编译桌面壳。Agent 探测与认证、模型调用、历史索引、MCP、终端、Git 和工作区清理使用示例状态。Bot 可读取用户在文件选择器中主动选择的 Markdown，粘贴路径需要补选本机文件。部分偏好保存在浏览器或 WebView2 的本机存储中。各演练模块之间尚未接入统一持久化服务。此版本不会启动真实 Agent、执行聊天中的命令或删除工作树。

浏览器预览和预置示例链接只提示目标应用。Windows 桌面版中，用户主动点击受支持的真实链接可启动外部应用。脚本只显示当前会话提供的源码，不执行。打开方式仅对 Argus 生效，不更改 Windows 的默认应用。
