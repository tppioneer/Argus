# Q18 · 只追问缺少的项目

> 历史 Mock 记录，保留当时的交互和验收结论。后续产品按[新版原型与冲突裁定](63-my-bot-architecture.md)和[版本计划](02-roadmap.md#release-gates)实施。

## 需求与界面

落实冻结原型 [54](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/specs/54.json) 的 V0.2 模拟交互。批次中有项目的任务可以先执行，缺少项目的标题原位等待。保留 [Q09](32-bot-scope.md) 的取消勾选留草稿和 [Q17](40-external-reports.md) 的外来报告单独确认。

- 核对时，勾选的标题中存在未选项目项且至少一项可派发，底部显示等待补选数量和「先分发 N 项」。点击后将勾选项一起提交。同批全都没有项目时仍需先选一个。未勾选项仍留在编辑器。
- 未分配的标题显示「待选项目」，列出已打开的项目按钮。点击项目即提交该项，并沿用批次里选好的子 Agent 和调度方式。旁边显示操作含义。只有新建独立会话后才允许查看方案，项目选择不代表同意修改。外来路径不能延后确认。
- 在任务卡和后台任务中都能处理待选项目。进度、活动和汇总显示真实状态。不为尚未分配的标题弹出对话框、创建空会话、生成审批或占用模型。用户可继续发消息，选项目不清空正在编辑的内容。

## 软件设计和数据

沿用 ArgusPort v1。在 relaySubmit 中显式声明 deferUnassigned。只允许普通标题携带空 projectId。持久化的 RelayTask 以空 projectId 表示待补选，保持原批次和顺序。自动轮询从指定项目后才记申请时间。调度和重开时跳过这些行。可执行的队列仍遵循重开暂停规则。使用现有 SQLite v3 快照，不增加表或修改已有会话。

新增 relayProject，按当前 botId、batchId、批内原始 index 定位，项目必须已打开，任务必须仍待选。分派前复用当前模型状态和原有调度器。一次变更包含选定项目、可执行的派发、活动与收据。不会自动提交授权。进度与统计把未分配项计为等待决定，和会话内审批分开。真实 Agent 与 MCP 暂缓。

## 主流程验收

以「导出 CSV 时列顺序错误」和「小屏幕下表头遮挡第一行」演示。先将第二项发至 Orbit Web，在首项等待时观察分析进展和状态。在恢复后为首项选择 Nova API，验证原批次内两个独立会话分别待确认，输入框的草稿保持原样。记录浏览器及 Windows WebView2 证据。仅运行主流程单元测试。

## 本地核对

- Chromium 使用独立存储，共三次打开。第二次打开时[先分发一项](evidence/q18-browser/bot-scope-partial.png)，在另一项等待时[查看分析进展](evidence/q18-browser/bot-scope-question.png)。第三次打开后确认完整快照一致。[后台任务](evidence/q18-browser/bot-scope-overview.png)中的四个会话请求与一个待选项目分开说明。返回对话后[补选项目](evidence/q18-browser/bot-scope-reopened.png)，[两项都产生独立方案](evidence/q18-browser/bot-scope-selected.png)，先前派发的任务记录未变，输入框保留「接下来检查导出权限」。
- 全新安装依赖后，前端 19 项主流程通过，包含分步指定项目与自动轮询。13 个连续契约事件回放、Go SQLite 主流程、go vet、基线静态核对、Windows GUI 资源及 ZIP 完整性检查均通过。便携包 SHA-256 为 `b177d489e9cc2711f434f3a1d5ad91da45213352f6c629ac814cdd2295323a8e`。

## Windows 实拍与原型对照

[Windows 运行 50694422364](https://github.com/tppioneer/Argus/actions/runs/50694422364)通过。已下载并核对 [145 张 WebView2 截图归档](https://github.com/tppioneer/Argus/actions/runs/50694422364/artifacts/17394032870)，本次对照其中五张。涉及项目、问题标题及 Agent 回复的数据均为 Mock，原生宿主使用临时 Windows 用户目录和 SQLite。

| design-v0.0.1 | Windows 0.6.0.17 |
| --- | --- |
| ![54 只追问缺少的信息](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/54-bot-question.png?raw=true) | ![一项待选，另一项分析中](evidence/q18-windows/bot-scope-question.png) |

原型的待选任务已有子会话和打开入口。当前实现先保存批次行，指定项目后才新建会话，避免产生没有归属的会话。样例使用模拟 Codex 与两个已打开项目。保留项目图标、行内按钮、待选状态与底部可继续输入的对话框。

1. 1340 × 836 下[先派发已有项目的一项](evidence/q18-windows/bot-scope-partial.png)，第二个标题直接在 Orbit Web 分析，生成自己的待审方案。首项留在原位置。
2. 重开后在 1000 × 600 下[查看后台任务](evidence/q18-windows/bot-scope-overview.png)。四个会话请求和一项待选项目分别展示。读回的完整快照与关闭前相同。
3. [返回对话选择 Nova API](evidence/q18-windows/bot-scope-reopened.png)。[两项都在原批次等待确认](evidence/q18-windows/bot-scope-selected.png)，仅新增一个子会话。逐项核对报告标识，第二项记录保持不变。补选项目期间输入框草稿仍在。未进行真实业务分析、输入法候选或高 DPI 设备验证。
