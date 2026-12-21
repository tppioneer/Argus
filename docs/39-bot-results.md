# Q16 · 在 Bot 汇总修改结果

> 历史 Mock 记录，保留当时的交互和验收结论。后续产品按[新版原型与冲突裁定](63-my-bot-architecture.md)和[版本计划](02-roadmap.md#release-gates)实施。

## 范围与交互

补齐[画面 60](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/specs/60.json)和[画面 61](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/specs/61.json)的 V0.2 模拟预览。按[画面归属](screen-map.md)将写出文件留在后续范围。沿用 [Q15](38-bot-reports.md) 的报告阅读体验，区分计划与实际返回的结果。

- 每批出现首份修复结果后，在卡片底部提供「查看全部结果」。全部返回后显示「修改结果」和回传会话数。每项仍显示各自的测试状态，收到结果不等于测试通过。未返回项仍可进入原会话处理。
- 已回传的任务点「查看结果」可在行内展开实际变更路径和验证输出。展示报告文件名，点击查看该版原文。独立提供「打开会话」进入来源。切换行只展开当次选中的结果。收起、打开预览和关闭预览不清除草稿。
- 「查看全部结果」打开只读 results.md，按当前批次顺序列出每项标题、项目、执行者、来源会话与执行状态。有回传时列出报告版本、基线、修复轮次、实际变更文件及验证记录。没有回传时仅显示阶段，不将拟修改清单当作已变更文件。保留模拟标志。完成或 Esc 返回原位置。未开放落盘、系统剪贴板、外部打开或自动授权。

## 数据和接口

沿用 ArgusPort v1 及 SQLite schema 3。数据来自当前 Bot 的单个 RelayBatch，复用 relayResult 核对项目、会话、线程、报告、版本及基线。仅用当前任务匹配的 Outcome 构建结果，不读会话最近一次变更。展示时生成纯文本快照，打开期间不重排，下次打开再收集结果。展开记录以批次与具体修复轮次为准，仅保存在组件内。预览不会发起任何业务命令或改变持久化数据。

## 验收计划

沿用双项目两份原报告演练。先审批第一项并单独允许验证，在另一项待确认时检查进度与摘要。之后按相同流程处理第二项，展开查看文件、核对原文、汇总和子会话定位。核对草稿、快照、重开后的 Markdown 和小窗口可见性，区分浏览器与 Windows WebView2。仅运行主流程。

## 本地验证 · 0.6.0.15

Chromium 用两个项目独立生成报告，再通过同一个批次关联。首次展开时聊天正文留白把第二项挤到了下方，调整卡片内外间距后按同样流程重跑，1340 × 836 下两项与底部入口同时可见。可在 frontend 中通过 `npm run verify:preview -- --reports` 复现。

- [首项回传](evidence/q16-browser/bot-results-partial.png)时，第二项仍有自己的待确认状态。两次批准和两次命令许可均在各自会话完成。
- [单项展开](evidence/q16-browser/bot-results-detail.png)与[整批预览](evidence/q16-browser/bot-results-summary.png)核对了源报告、会话、修复轮次、实际路径和验证输出，草稿与快照保持不变。可以从第一项进入对应会话。
- [1000 × 600 重开](evidence/q16-browser/bot-results-restored.png)时，汇总正文逐字一致，滚动到底部仍可见完成按钮。
- 全新安装依赖后前端 18 项主流程、13 个连续契约事件回放、Go SQLite 主流程、静态检查和原型归属核对通过。Windows x64 便携包的 GUI 子系统、清单与图标核验通过，ZIP SHA-256 为 `c279165ef985cfbca21c3ca77746e1a9bf86d9a7fef2c0c2a8ce92d8fa1ba750`。

## Windows 实拍与冻结原型

[Windows 运行 50689004916](https://github.com/tppioneer/Argus/actions/runs/50689004916)通过。[WebView2 截图包](https://github.com/tppioneer/Argus/actions/runs/50689004916/artifacts/17391837311)共 137 张，下载后已核对摘要。下图比较批次结果的查看路径与布局。设计图以两个问题标题为起点，演练使用两份独立会话报告和模拟登录样例。应用只展示模拟结果，保留版本及修复轮次，并省略下载操作。

| design-v0.0.1 | Windows 0.6.0.15 |
| --- | --- |
| ![60 修改结果](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/60-relay-results.png?raw=true) | ![实拍展开结果](evidence/q16-windows/bot-results-detail.png) |
| ![61 汇总预览](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/61-export.png?raw=true) | ![实拍整批结果](evidence/q16-windows/bot-results-summary.png) |

- [一项已回传，一项待确认](evidence/q16-windows/bot-results-partial.png)。前者列出对应修复的变更和测试，后者保留方案版本和待确认状态。
- 全部回传后，逐项与 SQLite 工作区快照核对来源会话、修复轮次、文件路径及验证输出。打开报告、查看汇总、回到草稿未改变快照。打开会话回到所选项的来源。
- [重开后核对汇总](evidence/q16-windows/bot-results-restored.png)。1000 × 600 演练视口中保留完整的只读正文，滚动后底部操作可见，汇总与关闭前一致。该项没有验证高 DPI 显示设备。
