# Argus V0.0.1 · Windows 桌面开发

桌面入口在 `main_windows.go`。Wails v3.1.0 用 WebView2 打开随应用编译的前端。窗口拖动、缩放、最小化、最大化和关闭由宿主管理。Agent 和项目信息使用前端样例数据。程序可根据用户明确点击，将网址和支持的文件交给外部应用。Go 侧没有注册项目读写、执行命令、访问凭证、连接 Agent 或清理 worktree 的服务。

[仓库安全护栏](GUARDRAILS.md) 默认关闭。部署配置固定在首次启动前。本版验证从首次启动起保持标准配置，不切换护栏或测试护栏场景。

## 1. 从源码运行

在 Windows 11 普通用户权限下打开 PowerShell，进入带有 `go.mod` 的解压目录。建议在本机磁盘操作，避免远程共享目录的执行限制。

| 依赖 | 要求 |
| --- | --- |
| [Go](https://go.dev/dl/) | 1.26 及以上，建议使用已验证的 1.27.5 |
| [Node.js](https://nodejs.org/) 与 npm | Node.js 22.14 及以上，用 npm 安装锁定的依赖 |
| [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) | 在运行桌面程序的机器安装 Evergreen Runtime |
| PowerShell | Windows PowerShell 5.1 或 PowerShell 7 |
| 网络 | 首次构建需要访问 Go 模块代理和 npm 仓库 |

```powershell
go version
node --version
npm.cmd --version
.\scripts\windows\build.ps1
.\build\windows\Argus.exe
```

默认目标为 Windows x64。生成的是未签名的本地预览程序，交付包不包含安装程序、证书和 WebView2 安装包。构建使用 Go 模块、内置资源生成器和 npm，无需全局安装 Wails CLI、C 编译器或 Windows SDK。

- Windows on ARM 使用 `.\scripts\windows\build.ps1 -Arch arm64`。两种架构共用输出路径。保留多个版本时请先将上一次的产物另存。
- 已经在 `frontend` 中运行过 `npm ci` 和 `npm run build` 时，可以执行 `.\scripts\windows\build.ps1 -UseExistingFrontend`。此选项直接使用当前 `frontend/dist`，修改源码后需要重建。
- 如脚本策略阻止运行，请按团队的代码签名与脚本执行规范处理。脚本不会修改系统策略。
- 桌面程序使用 WebView2 默认配置目录。测试时使用单独的 Windows 用户，避免用户缩放、历史缓存或已有程序实例影响验收。

## 2. 资源与窗口约定

| 位置 | 约定 |
| --- | --- |
| `frontend/dist` | 构建后由 Go 的 `embed` 整体嵌入。入口为 `index.html`。仅放可发布的静态资源，避免放入私有文件、密钥和开发环境配置 |
| `internal/webui` | 对每个 HTML 页面在字面量 `<head>` 之后插入宿主标记和 `/wails/runtime.js`，再执行前端模块。静态资源由内嵌服务器提供 |
| `frontend/src/services/window.ts` | 通过 `document.documentElement.dataset.host === 'wails'` 识别桌面环境。只从这个适配层调用 `Minimise`、`ToggleMaximise`、`Close` |
| `frontend/src/services/openWith.ts` 与 `internal/openwith` | 浏览器只模拟打开应用。Windows 宿主校验实际链接和工具，默认关联走 ShellExecute，指定应用通过独立参数传入目标。没有通用命令接口 |
| 自绘标题栏 | 可拖动区使用 `--wails-draggable: drag`，按钮、输入框和可点击区域使用 `--wails-draggable: no-drag`。浏览器模式不调用原生窗口 |
| `scripts/windows/app.manifest` | 普通用户启动，声明 PerMonitorV2 DPI 感知、公共控件和长路径支持 |
| `scripts/windows/resources` | 用 `design/assets/brand/Argus.ico`、应用清单和版本信息生成临时 `.syso`，编译后回读 EXE 校验架构、GUI 子系统、清单和图标。脚本结束时移除自己生成的临时文件 |

初始窗口目标尺寸为 **1340 × 836 逻辑像素**，居中显示，按主屏可用工作区限制宽高。最小尺寸为 1000 × 600，工作区更小时继续受其限制。窗口内使用自绘标题栏。样张中的桌面背景、外部留白和系统阴影不属于客户端内容。100% 缩放下 1 个逻辑像素对应 1 个物理像素，125% 下名义物理尺寸为 1675 × 1045。DWM 边界、系统阴影、取整和工作区限制都会影响屏幕截图尺寸。

[客户区参考](../design/client/README.md) 收录 07A 和 30 在三个窗口尺寸、三种缩放组合下的 10 张模拟截图与控件坐标。在已构建的 `frontend` 目录运行 `npm.cmd run client:check` 可单独核对。

## 3. 自动验证与 CI

只运行 Go 资源路由单测时，在根目录执行 `go test ./internal/webui`。未设置 `ARGUS_UI_DIST` 时，针对真实打包入口的测试会跳过。构建脚本会自动设置此路径，并逐页验证页面可以加载且宿主脚本只注入一次。

将根目录连同隐藏的 `.github` 目录提交到 GitHub 后，`.github/workflows/windows.yml` 会在推送、拉取请求或手动触发时启动。它使用只读仓库权限，运行 Windows x64 检查，完成后不上传可执行文件。可用以下命令在 Windows 本地复现。

```powershell
$ErrorActionPreference = 'Stop'
go mod download
if ($LASTEXITCODE -ne 0) { throw 'Go download failed' }
go mod verify
if ($LASTEXITCODE -ne 0) { throw 'Go verification failed' }
Push-Location frontend
try {
    npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' }
    npm.cmd test
    if ($LASTEXITCODE -ne 0) { throw 'Frontend unit tests failed' }
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }
    npm.cmd run browser:install
    if ($LASTEXITCODE -ne 0) { throw 'Browser installation failed' }
    npm.cmd run test:ui
    if ($LASTEXITCODE -ne 0) { throw 'Interaction tests failed' }
} finally {
    Pop-Location
}
node scripts/windows/window-contract.mjs
if ($LASTEXITCODE -ne 0) { throw 'Window contract failed' }
node scripts/windows/open-contract.mjs
if ($LASTEXITCODE -ne 0) { throw 'External application contract failed' }
go test -mod=readonly -count=1 ./...
if ($LASTEXITCODE -ne 0) { throw 'Go tests failed' }
.\scripts\windows\build.ps1 -UseExistingFrontend
```

Windows CI 覆盖浏览器交互、编译和资源校验。标题栏测试在 Chromium 中模拟宿主，对七个常规模块检查拖动区域、窗口按钮调用与窗口边距。像素对比在与基准一致的 Linux Chromium、字体和渲染环境下独立运行，跨系统比较时保留差异图供人工复核。多个架构请使用各自独立的工作目录。Linux 上也可用 PowerShell 7 交叉编译 Windows 程序，须另行完成 Windows 真机验收。

### Windows 真机冒烟

在有交互式桌面的 Windows 测试机上关闭现有 Argus 实例，确认 WebView2 可用，然后运行以下命令。

```powershell
.\scripts\windows\smoke.ps1
```

脚本启动自己的一份预览程序，检查主窗口响应和该进程创建的 WebView2 浏览器进程，然后向本次启动的窗口发送正常关闭请求。超时时请保留控制台报错，按提示处理残留实例。共享现有 WebView2 进程可能导致误报。无桌面的服务账户只运行构建和浏览器测试。

### 真机人工验收

冒烟通过只说明窗口和渲染进程已启动。重新打开 EXE，逐项记录以下结果。截图应保留原始像素，记录操作系统版本、WebView2 版本、屏幕分辨率、缩放倍率和会话页面。

| 条件 | 通过标准 |
| --- | --- |
| 1920 × 1080，100% | 应用内容完整，品牌图标、中文、首屏交互和内嵌资源正常。按钮可点击，没有重复的 Windows 标题栏 |
| 1366 × 768，100% | 窗口不遮住任务栏，用户能访问导航、对话输入和关闭按钮。内容溢出时可以滚动 |
| 2560 × 1440，125% / 150% | 图标、文字清晰。标题栏空白区可以拖动，标题按钮不会触发拖动。最大化、还原、最小化与任务栏恢复正常 |
| 两块不同缩放的显示器 | 跨屏拖动后检查命中位置、浮层、输入法候选框与焦点。用 Win + 方向键测试贴靠并记录结果 |
| 中文输入法与键盘 | 选择候选词的回车不会误发消息，Tab 能到达可操作控件，Esc 可退出当前浮层 |
| 模拟并发与历史会话 | 切换页面后可继续操作。局部等待不会抢焦点，历史会话按项目和 Agent 呈现。关闭按钮及 Alt + F4 能正常退出 |

遇到白屏时先检查 WebView2 运行时和首个 HTML 入口，重新完整构建，再排查字体、脚本与资源 URL。不要用网页截图替代 Windows WebView2 验收记录。首次外发前另行安排代码签名、安装升级流程、依赖许可审查和真实业务接口的权限设计。


### 对话链接的 Windows 验收

在「设置 → 常规 → 默认打开方式」核对网页与 Markdown 两项。默认跟随 Windows。在 Program Files、Program Files (x86) 和当前用户 LocalAppData 常见安装目录检测 Google Chrome 和 Visual Studio Code。便携安装或自定义目录可能无法列出，仍可跟随 Windows 已有的默认关联。未找到应用时禁用相应选项，已存选择仍可改回跟随 Windows。

1. 在普通会话中，单独发出一个允许访问的测试网址，再单独发送一个本机已存在、无空格的 .md 文件绝对路径。仅发送、悬停或复制时应用不应启动。点开自己的消息时检查默认浏览器和默认 Markdown 应用是否分别打开了正确的目标。
2. 分别选择 Google Chrome、Visual Studio Code，点击完成，重启后用同一条消息重复验证。原有会话、草稿、系统默认关联不改变。演示回复中的虚构 IP 与 Markdown 路径只提示目标应用，不触发真实调用。
3. 在「优化首页加载性能」中追问「这次涉及哪些代码文件？」，点击示例脚本，核对右侧行号和 PowerShell 高亮，不应启动外部应用。
4. 用网页和 Markdown 验证错误处理。应用缺失、文件已删除时提示错误，不重试其他应用。额外检查含空格和中文的 Markdown 目标、取消设置与重置。文件检查限本机磁盘，不跟随链接、重解析点和映射网络盘。

## 验收悬浮球与快捷提交

1. 进入 Orbit Web 的登录会话，回答当前问题。展开已查阅文件，打开 TypeScript 预览，切换回变更。悬停和固定菜单时确认对话宽度不变。
2. 从「更多操作」进入「演练切换 Agent」。在不同显示缩放下检查两个扇区的命中位置和说明卡。完成交接并回看原会话，确认草稿仍在、输入只读。
3. 返回工作台，进入「演练快捷提交」。选择企业 git mr、目标分支和同步开关，点「仅保存配置」。单击提交代码，确认只有一条新请求，Ctrl + 鼠标左键能重配。工作区文件不应发生任何变化。
