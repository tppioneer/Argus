# ISSUE-09 · 并发结果预览与导出一致

Windows x64 0.6.0.72 · [OpenSpec](../openspec/changes/live-report/design.md) · [交互依据](64-viewshot-v2-review.md)

并发完成期间需要知道保存的确切快照。原预览可自动更新，但没有把修订写入导出文件，读取失败时也无法原地重试。

## 界面

在同一个结果窗口同步正文、决定、状态、回执和修订，保留滚动位置。同步或导出中暂停重复保存，保存后提示实际修订。

## 服务和数据

按批次修订和关联会话序号触发刷新，忽略过期回应。保存绑定用户点击时核对过的正文及修订，宿主重生成并比对，文件选择期间冻结预览。

## 验收路径

在五项任务中第三项完成后打开预览，保持窗口直到其余两项完成，核对同一修订的 Markdown。预览显示五份结果，导出正文与已核对的快照一致。任务中断或等待原请求时如实显示状态，不把先前尝试标作新结果。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 aed9a6748063641cb875d1ff23da673904450b1b0161a55357b1481df113b2be。

## Windows 交付

[构建 36aca7f](https://github.com/tppioneer/Argus/actions/runs/50865713461) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.72/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.72/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[report-progress](evidence/issue-09/codex-report-progress.png) · [bot-results](evidence/issue-09/codex-bot-results.png)。模型响应由本地测试服务提供。

Windows 的本地响应服务在第 3 项完成时保持后两项等待，在同一个预览中检查 3 份再到 5 份正文。另存正文的一致性由 Go 主流程核对，Windows 截图未操作系统文件选择器。
