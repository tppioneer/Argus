# BOT-04 · 业务决定与版本化授权

Windows x64 0.6.0.46 · [OpenSpec](../openspec/changes/task-decisions/design.md) · [交互依据](64-viewshot-v2-review.md)

UI-08 要求业务问题、代码方案和命令许可独立处理，当前项目不因某一项等待而整体阻塞。

## 界面

真实计划中的问题保存在对应任务，侧栏与 Bot 输入框上方共用同一份选择。逐项明确回答，可暂缓。来源会话的文件方案展示原因、范围、验证与版本，补充要求换版且旧决定失效。

## 服务和数据

服务创建唯一请求和作用域摘要。答复只推进对应任务，不可授予写入、测试或交付许可。文件方案和命令复用 LIVE-07 的一次性决定，工作树就绪前不触发写入。业务答复和状态随批次修订持久化。

## 验收路径

处理六条输入中一项业务选择，继续原计划并读取历史回执。等待项按原请求单次确认，其余任务可运行，回答仅作为该项分析输入。未明确选择时不提交。

业务问题支持模型给出的选项及用户自填回答。业务选择进入对应子任务提示，绝不代答另一个请求。回传的文件方案、补充修订、单次命令按 LIVE-07 执行。执行者没有专属工作树时仅分析，写入能力在 SCH-02 开通。验收用例以官方 CLI 和本地响应服务处理订单规则与五项独立执行。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 6bc05f20da1bdcb8a42b72243bfa2d16d3bbd2b80460657b2de4edeb50e30fa5。

## Windows 交付

[构建 fdc8b09](https://github.com/tppioneer/Argus/actions/runs/50833539414) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.46/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.46/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[bot-rule](evidence/bot-04/codex-bot-rule.png)。模型响应由本地测试服务提供。
