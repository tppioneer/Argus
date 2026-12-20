# Argus · Windows V0.0

以 Windows 最新确认稿为基础的设计工程。包含 11 个功能章节、102 个可复现界面状态、严格 TypeScript 源码、Windows 桌面宿主、组件库、视觉基准和验收脚本。

**先解压整个文件夹。** 只需浏览设计时，双击 [design/index.html](design/index.html) 即可搜索编号和标题。方向键切换画面，点击图片打开 2 倍原图。右上角可打开随包保存的 [原版交互原型](design/prototypes/Argus-Windows.html)。这两份文件无需安装 Node 或 Go。

要交给 Codex 开发时，直接打开含本文件和 `go.mod` 的整个目录，保留隐藏文件。让 Codex 先读 [AGENTS.md](AGENTS.md) 和 [模块交接表](docs/HANDOFF.md)。后者附有一条可直接使用的下一轮任务示例。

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
| `/guide.html` | 搜索 102 张确认图。点击「进入演练」打开相应操作起点 |
| `/catalog.html` | 11 个基础组件的明暗主题、键盘、授权与反馈示例 |
| `/argus-history.html#project` | 07A 同项目跨 Agent 会话、历史筛选与移入项目列表 |
| `/argus-thread.html` | 20 当前会话等待选择，后台会话继续工作 |
| `/argus-bot.html` | Bot 创建、已有报告交接、按标题分析与原会话续改 |
| `/argus-focus.html#overview` | 并发概览和需要用户决定的事项 |
| `/argus-space.html#history` | 从历史任务进入工作区回收 |
| `/argus-guardrails.html#sensitive` | 企业安全护栏独立演练，覆盖 S01–S05 |

**安全护栏默认关闭。** 在 [部署配置](frontend/public/argus.config.json) 中设置 `guardrails.enabled`。通过图集查看示例不改变产品配置。参阅 [启用方法、判定规则和接入边界](docs/GUARDRAILS.md)。

编号表示交互过程中的画面，多个状态可以共用入口。完整路径见 [102 个界面状态](design/SCREENS.md)。运行中的界面由 React 组件渲染。原图只供设计查阅与测试，未打入桌面程序。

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

- `npm run check` 依次执行单测、构建、交互检查和 11 张代表图的比对。
- `npm run verify` 进行完整的 102 图回归。单独运行 `npm run visual` 读取已有 `dist`，所以改源码后应先构建。
- 在 `frontend/test-results/visual/index.html` 查看结果。失败的页面自动保留实测图和差异图。使用 `--save` 可同时保留通过的页面。

原图使用 Chromium 在固定渲染环境下截取。Windows 字体、缩放与 WebView2 版本会影响像素对比。验收条件与交付时的实测结果见 [验证记录](docs/VALIDATION.md)。

## 设计与源码

| 文件或目录 | 内容 |
| --- | --- |
| [design/DESIGN.md](design/DESIGN.md) · [tokens.json](design/tokens.json) | 97 个设计变量，包含布局、颜色、字体、圆角、阴影和主题 |
| [design/INTERACTIONS.md](design/INTERACTIONS.md) | 主路径与分支、确认范围、阻塞与返回、错误和撤销约定 |
| [design/assets](design/assets/README.md) | Argus 图标、Agent 标志、可变字体和第三方许可 |
| [frontend/src](frontend/src) | 入口、Windows 外壳、组件库、六个业务目录和宿主适配层 |
| [frontend/tests](frontend/tests) | 交互断言、视觉场景、报告生成与部分单元测试。其余单元测试与源码同目录 |
| [main_windows.go](main_windows.go) · [internal/webui](internal/webui) | Wails v3 窗口、内嵌资源和运行时桥接 |
| [.github/workflows/windows.yml](.github/workflows/windows.yml) | Windows 上安装、构建、行为测试、桌面编译和资源校验的 CI 配置 |

## V0.0 的边界

现在可以操作界面、验证交互和编译桌面壳。Agent 探测与认证、模型调用、历史索引、MCP、终端、Git 和工作区清理使用示例状态。允许读取用户在文件选择器中主动选择的 Markdown，粘贴路径只匹配演示报告。个别偏好会保存在浏览器或 WebView2 的本机存储中。各演练模块之间尚未接入统一持久化服务。此版本不会启动真实 Agent、执行命令或删除工作树。
