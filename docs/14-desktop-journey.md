# T21 · Windows 工作台验收

从干净的临时用户目录开启默认配置。沿用 [I1 的窗口和键盘操作](11-mock-acceptance.md)。全程显示 Mock。以下操作使用独立的 Orbit 和 Nova 样例，所有命令文字、文件与结果均由模拟端供给。

1. 在 Orbit 生成报告，查看正文和路径，重启后拒绝 v1。确认没有修复，再生成 v2。通过待处理批准，Esc 返回会话，核对原线程和本轮两个文件。
2. 命令待处理时重启，稍后处理，再从待处理仅允许本次。已处理记录应与原请求一致。重启查看差异、TSX 和通过的验证输出，核对草稿。
3. 打开 Nova 的同名会话，批准 v1。使用键盘拒绝验证命令。应保留三个变更和未运行状态，原 Orbit 记录不变。打开 PowerShell，切到 TypeScript，关闭结果区，检查底部输入框和草稿。
4. 重开后再次核对结果。从 Windows CI 的 Argus-Windows-captures 下载整套截图，按流程查找 approve-v1、proposal-declined、approve-v2-inbox、repair-authorization、command-inbox、command-approved、result-diff、result-tsx、result-test、command-denied、code-ps1、code-ts、restored-denial。

运行方式见 frontend/scripts/windows-walkthrough.mjs。脚本通过窗口操作发出决定，从只读快照核对归属和次数。WebView2 客户区尺寸由自动化设置。Windows 系统级缩放、物理输入法和真实项目均不在本脚本范围内。

## 记录

T16–T19 首次 Windows 运行在判断待处理时读到了错误阶段。方案和命令都使用等待状态。验收脚本现在等待命令卡实际出现，再读取 SQLite。[修正后 Windows 运行](https://github.com/tppioneer/Argus/actions/runs/50655178633) 已通过。此项修正未改变产品的批准、拒绝或执行逻辑。

### T21 本地复现

在独立 Chromium 存储中，9 次打开页面，生成 46 张截图。拒绝 Nova 的验证后，三个文件和原始命令决定仍在，其他会话逐项一致。1000 × 600 返回会话后输入框底边为 560 px，草稿不变。1280 × 720 重开后保留未运行及原因。以下是浏览器构建的实拍，Windows 截图和 SQLite 的验收另见对应提交的 Actions。

| 决定 | 结果 |
| --- | --- |
| [拒绝方案](evidence/mock4/proposal-declined.png) | [批准新版并单次允许验证](evidence/mock4/command-approved.png) |
| [文件差异](evidence/mock4/result-diff.png) | [TSX 只读页](evidence/mock4/result-tsx.png) |
| [拒绝验证](evidence/mock4/command-denied.png) | [重开查看未运行原因](evidence/mock4/restored-denial.png) |

[Windows T20](https://github.com/tppioneer/Argus/actions/runs/50655603811) 和 [Windows T21](https://github.com/tppioneer/Argus/actions/runs/50655861211) 的原生 WebView2 验收及截图上传均通过。T22 抽取共用操作到 [desktop-journey.mjs](../frontend/scripts/desktop-journey.mjs)，保留 Windows 临时用户目录与 SQLite 断言，并单列本地 Chromium 运行入口。
