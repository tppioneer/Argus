# AG-35 至 AG-40 验证记录 · Windows 0.6.0.174

## 已验证的主流程

- 前端执行 `npm run verify`，通过 TypeScript、Vite 构建、32 项测试以及 13 个连续事件的契约回放。Go 执行 `go test -mod=readonly -count=1 ./...`，另以 production 标签交叉构建 Windows x64。
- Codex 保留原生模型目录、分配后核对档位和上下文事件。Windows 流水线通过 `Argus-Codex-conversation-0.179.0` 等产物保留会话截图。测试版本不构成安装版本限制。
- OpenCode 1.19.6 的 Run 与 ACP 均接本地模型回环。TestOpenCodeSession 验证 high 进入实际请求，TestOpenCodeACP 验证续聊和排队。两条通路检查上下文 4 / 64,000。另在 OpenCode 2.6.7 通过 TestOpenCodeWorker 的执行和恢复流程。2.x 的模型详情由 ACP 探测，Run 仅在确认支持后传递变体，缺少容量保持空环。
- DSH 0.3.0-rc.4 的 TestDshAnalysis 在同一线程切换固定模型并连续自动分配，核对四次请求的 low、原有模型记录和上下文事件。
- ZCode 4.2.0 的 TestZCodeCLI、TestZCodeDesktop 覆盖切换模型、同一模型单独调档和原线程续聊。回环核对请求与 6 / 64,000 的占用。桌面协议使用 Linux 测试宿主和独立配置，未访问个人桌面版凭据。
- Antigravity 1.6.4 完成真实 ACP 握手。TestAgyFlow 使用协议样例检查 thought_level、权限回执和 2,400 / 128,000 的用量。登录账号能否收到上述两种声明仍取决于具体模型与原生版本。

## 截图和范围

Windows 截图来自该提交的 GitHub Actions 客户端任务。四款适配器另在 Chromium 中运行同一 LiveWorkspace，回放上述 Go 会话快照并实际点击选择器，检查轮询支持数、原生开关、占比及标题栏布局。修正轮询时标题栏“模型占用”提示的样式作用域。抓图使用临时目录，不将测试会话或账号材料放进仓库。

真实 CLI 使用隔离配置与回环服务，不代表付费在线模型实测。未确认用量时保持 --，不将轮询偏好当作模型实际已采用的档位。未改变调度次序、授权模式或 Bot 子任务控制。
