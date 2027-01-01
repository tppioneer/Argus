# INPUT-09 · Windows 0.6.0.248 · 验证记录

## 设置与输入

本地以 Chromium 158 加载 Argus 生产前端，用隔离的 Wails 接口回环提供普通 Codex 会话。窗口客户区 1340 × 836，设备像素比 1，检查浅色和深色主题，应用缩放 100% 与 125%。新增交互没有对应的冻结参考画面，沿用 .247 真实工作区与 UI-07 的输入区布局。

- 在「设置 → Agent 与模型 → Agent 接入 → Codex」用鼠标打开、空格关闭，再打开并保存。重开设置可读到开启状态。初版两组卡片边线相接，已将预测和连续发送放入同一组。
- 轨道 39 × 22，圆点 16 × 16。关闭时左距 3，打开时右距 3，垂直上下各 3，行程 17。数值均为按应用缩放折算的 CSS 像素。
- 发送一条消息，回答完成后收到一次预测请求。建议以占位文字出现，草稿值为空。示例短句下输入区高度仍为 44，提示与会话工具图标留白 10。按 Tab 后请求数不变，补充文字后按 Enter 只发送编辑后的消息。新一轮按 Esc 可忽略，直接输入保留用户的原文。

## 可复跑检查

前端运行 `npm ci` 和 `npm run verify`，检查 TypeScript、构建、37 项主流程测试及 13 个连续事件的契约回放。根目录运行 `go test -mod=readonly -count=1 ./...`，其中 `TestComposerModelPreferencesAndQueue` 校验偏好重开，`TestComposerPrediction` 验证预测请求与主会话隔离。

在 Windows CI 的 Live conversation 作业配置 `ARGUS_TEST_CODEX` 指向 Codex CLI 0.179.0。`TestCodexNativeComposerPrediction` 启动原生 App Server，通过本机 Responses 夹具检查前轮回复进入采样上下文、返回建议后原线程和消息不变。具体执行结果见本分支 PR 的检查记录。

浏览器回环不代表 Windows WebView2 实机验收。未使用真实用户账号或付费模型，线上建议质量、时延和实际用量待实机核对。
