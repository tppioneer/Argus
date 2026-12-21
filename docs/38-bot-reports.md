# Q15 · 在 Bot 内连续查看报告

> 历史 Mock 记录，保留当时的交互和验收结论。后续产品按[新版原型与冲突裁定](63-my-bot-architecture.md)和[版本计划](02-roadmap.md#release-gates)实施。

## 目标与界面

补齐[画面归属](screen-map.md)中 [48 查看 Markdown 原文](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/specs/48.json) 的 V0.2 交互预览。用户在 Bot 内核对报告后仍可留在当前批次。沿用 675 像素宽的 Windows 弹窗，文件名作标题，显示可选择的 Markdown 原文、项目、来源会话、基线、方案、目标文件与验证建议。正文独立滚动，底栏保留模拟标识和完成按钮。

1. 「核对来源与项目」里可阅读本次已勾选且可关联的报告。未登记的路径仅作文字线索。选中的项目、勾选和输入内容在关闭阅读窗口后保持。
2. 每批的「任务进度」标题栏显示查看入口与可读报告数。只要本批有报告就可以查看，无需等待其他任务跑完。「查看方案」仍回到来源会话操作。
3. 打开后锁定当时的报告与顺序。多份时在底部显示序号和前后翻页按钮，换页回到原文开头。标题与正文同步更新，可用 Tab 聚焦翻页按钮，再用 Enter 翻页。Esc、右上角关闭或「完成」返回原处。后台新增的报告在下次打开时加入。

## 数据与权限

仅在前端保存本次打开的报告数组和页码。核对阶段按完整路径和当前请求解析，检查项目、报告标识和版本。分发后按照当前 Bot 当前批次记录的项目、会话、线程和报告标识查找，保留已完成任务的历史报告。只显示来自快照的文字。不解析 HTML，不请求资源，不读取本地文件。无下载、审批、许可或派发副作用。审批依旧需要在原会话或待处理中明确决定。复用 ArgusPort v1 与 schema 3，不新增命令、持久化字段或依赖。

## 验收计划

在既有 Windows 和 Chromium 的主流程中，先核对一份已关联报告和其他项目的标题，Esc 回到核对窗口。派发后在任务进度查看不同项目的原文，翻页并返回。检查首份报告、模拟线程标识、任务顺序、草稿及工作区快照。重开后仍可查看原报告。小窗核对底栏和正文滚动。只演练正常流程。

### 从会话添加

[45 从会话添加报告](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/specs/45.json)与 48 组成一条完整路径。把原来一次添加一条的入口调整为多选，行内保留项目名称、报告路径、会话标题和逐项预览。全选与取消全选只作用于当前可用的记录，已有草稿中的报告和已经分发的报告不再重复添加。返回时保持勾选。确认添加按列表顺序把路径附加到草稿，用户仍需主动发送并核对项目。关闭时不改动草稿。用两个独立模拟会话的现有报告走完选择、预览、添加和派发，核实未重复创建子会话。

## 本地验证 · 0.6.0.14

- Chromium 主流程完成 83 张截图，另有双项目报告专项 3 张。专项通过 `npm run verify:preview -- --reports` 在 frontend 执行。两份报告均保留原项目、会话与报告标识，派发前后两个会话快照相同。首次试跑期间旧步骤仍按单击添加操作，更新为勾选和明确添加后从头复验通过。
- 混合派发场景中，一份已有报告和另外两个标题进入同一批次。读取原文、切换项目和关闭弹窗不改变草稿、勾选与快照。重开后第一份报告仍对应已完成的原会话。[多选](evidence/q15-browser/bot-reports-picker.png) · [首份](evidence/q15-browser/bot-reports-first.png) · [小窗翻页](evidence/q15-browser/bot-reports-next.png)。
- 干净安装依赖后前端 17 项主流程、13 个连续事件回放、Go SQLite 主流程及静态检查通过。Windows x64 便携包已核对 GUI 子系统、图标、清单与 SHA-256 `7810bb555d88b644e371ca8fdb08af156d0030708fcaf230dbf19e5d53cc6caf`。Q14 现场工具继续绑定其自身的 0.6.0.13 程序。

## Windows 实拍与冻结原型对照

[Windows 主流程](https://github.com/tppioneer/Argus/actions/runs/50686065425)通过。[WebView2 截图包](https://github.com/tppioneer/Argus/actions/runs/50686065425/artifacts/17390457889)共 133 张，已回读核对。下表使用工作台截图，选取相同交互的原型作对照。原型使用三个问题，实际多选演练使用两个项目的模拟登录样例。原文阅读演练继承了已保存的深色偏好，增加了切换报告的操作。Mock 阶段没有真实报告文件，不显示下载按钮。

| design-v0.0.1 | Windows 0.6.0.14 |
| --- | --- |
| ![45 从会话添加](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/45-relay-pick.png?raw=true) | ![跨项目选择](evidence/q15-windows/bot-reports-picker.png) |
| ![48 查看原文](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/48-report.png?raw=true) | ![批次中的第一份报告](evidence/q15-windows/bot-reports-first.png) |

- [核对两个来源](evidence/q15-windows/bot-reports-review.png)后[关联到原会话](evidence/q15-windows/bot-reports-linked.png)。确认分发前后 SQLite 检查点中的会话数组保持一致，两条任务均引用原会话和报告。
- 混合批次先[读取一份已有报告](evidence/q15-windows/bot-source-read.png)。分发后只有两个新标题新开会话。查看三个任务的报告，核对[1000 × 600 视口中的第二份](evidence/q15-windows/bot-reports-next.png)和[重启后的首份](evidence/q15-windows/bot-reports-reopened.png)，文件名和正文与对应检查点一致。阅读操作未产生新的决定。
- 以上为 WebView2 演练，仍使用预设文本和模拟路径。窗口尺寸来自演练视口。R12 的实体输入法与系统高 DPI 条件仍待实测。
