# Q23 · 回看交接时的会话与变更

## 需求与交互

延续 [Q22 交接](45-session-handoff.md)。参考冻结版 [H01E 原会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/screenshots/H01E-original.png)与 [H01H 交接时的变更](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/screenshots/H01H-snapshot.png)。

- 从接手卡点击「原会话」进入只读视图，保留接手会话的草稿、阅读位置和右栏。展示当时的消息、已确认业务选择与该次报告对应的修复结果。底部显示只读说明与「前往接手会话」。从侧栏正常打开来源会话仍可继续处理原有工作。
- 有变更时复用右侧差异、代码、行号和验证输出。上方注明「交接时的变更」，只展示指定轮次，隐藏文件审阅动作。窄窗口沿用右栏覆盖会话的行为。Esc 逐级关闭代码、差异和只读视图，回到原入口。回看不发送、不重试、不授权。
- 已交付的旧卡片缺少交接时的记录，不补造当时的内容，保持原展示。旁边的实际来源会话可继续访问。

## 软件与存储

新的交接消息在本机附加 originView，仅供界面使用，不进入提示词、备注和下一次交接。复用现有来源消息与修复轮次，记录项目内的来源线程、标题、模型、最后一条有效消息及已显示字符数，跳过尚无文本的流式占位。原有消息只追加，流式文本只在末尾增长。回看时核对项目、来源 ID、线程和截止消息，截取当时的可见文本，不包含后来的回答。使用文字和角色渲染，不实例化来源会话的可操作控件。

对于本任务已产生的模拟改动，保存修复轮次、报告引用与当时的验证状态和输出。模拟变更只生成一次，等待授权时取自当前修复，完成后由既有 outcome 归档。回看只按原轮次和报告读取，等待命令许可时的验证状态独立保留。不会读取本机文件。SQLite v3 沿用消息 JSON，恢复时不重放任何操作。

## 验收

在已完成的独立工作区交接后回看变更，切换文件，返回原会话卡片。另以模拟任务等待命令许可时交接，原会话继续完成验证，重开后回看当时状态。主流程同时核对已显示的消息、来源、轮次和工作区快照。

## 本地记录

- 通过 25 项前端主流程、13 个契约事件回放、Go 存储主流程、go vet、39 份冻结参考核对和 Windows GUI 文件检查。便携版 ZIP 的 SHA-256 为 `b312226d4553a1f85b4517865235fd9f0c9d5a0b6065d22822e2d6bf68a2f904`。
- 主流程单测在等待命令授权时交接。回到原会话授权并完成模拟验证，重开检查点后原会话的验证状态为 passed，交接记录为 notRun。消息范围、变更和轮次与当时一致。
- 在临时 Chromium 存储运行 `npm run verify:preview -- --worktree` 与 `npm run verify:preview -- --handoff`。核对[纯对话](evidence/q23-browser/origin-conversation.png)、[小窗口](evidence/q23-browser/origin-compact.png)、[只读回看](evidence/q23-browser/origin-history.png)、[差异](evidence/q23-browser/origin-diff.png)、[切换文件查看代码](evidence/q23-browser/origin-code.png)及[验证输出](evidence/q23-browser/origin-verified.png)。逐级 Esc 返回后焦点回到入口，接手会话草稿与存储快照保持不变。

## Windows 实拍与原型对照

[274af1f 的 Windows 回归](https://github.com/tppioneer/Argus/actions/runs/50710390897)已通过安装升级、WebView2 交接、原会话回看、文件切换与重启恢复。[截图归档](https://github.com/tppioneer/Argus/actions/runs/50710390897/artifacts/17400472526)包含 170 张图，SHA-256 为 `daf2339c92e2e1accc8e0c967266bb8d903978c058d6d9bbca463a90d2e23faf`。

| 冻结设计 V0.0.1 | Windows 0.6.0.22 实拍 |
|---|---|
| ![H01E 原会话](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H01E-original.png?raw=true) | ![原会话只读记录](evidence/q23-windows/origin-history.png) |
| ![H01H 交接时变更](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H01H-snapshot.png?raw=true) | ![查看交接时的差异](evidence/q23-windows/origin-diff.png) |

回看时保留接手会话的侧栏定位。底部只读提示与返回入口在 [1000 × 600](evidence/q23-windows/origin-compact.png) 和 [1340 × 836](evidence/q23-windows/origin-conversation.png) 均可见。右栏使用现有的文件下拉框切换变更，支持[单文件代码与行号](evidence/q23-windows/origin-code.png)和[交接当时的验证输出](evidence/q23-windows/origin-verified.png)。已核对返回后草稿和快照不变。

实拍为交接前已完成模拟验证的样例。交接后原会话才完成模拟验证的顺序由本地主流程单测覆盖。当前只回看已存储的消息文字、变更与验证信息，富文本交互及附件不重建。未使用外部服务或真实工作树。
