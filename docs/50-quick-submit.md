# Q27 · 快捷提交配置与当前会话回执

> 历史 Mock 记录，保留当时的交互和验收结论。后续产品按[新版原型与冲突裁定](63-my-bot-architecture.md)和[版本计划](02-roadmap.md#release-gates)实施。

## 交互

V0.5。对照冻结版 [H02–H02K](screen-map.md)，仅在当前项目的模拟会话生成提示词。工作区、分支和文件数取自模拟快照。未连接 Git 或外部执行者。

1. 有变更时，输入框上方显示源分支和模拟工作区改动文件总数。按项目、目录、分支汇总已记录的变更路径并去重。文件数仅供查看，不指定为提交范围。悬浮球提示提交方式、目标和同步状态。Ctrl + 鼠标左键点球心或提交扇区均可重配。
2. 首次 git push 默认指向 origin 下的同名分支。git mr 使用企业 PR 的目标短名，排除源分支。复用 Dropdown，提供模拟分支候选和手工输入。切换方式时各自保留本次填写内容。提交说明由 Agent 生成。
3. 同步默认关闭。开启后提示词明确要求先预检，再 fetch 最新目标并 rebase，出现冲突停止。只纳入本会话改动，未纳入的内容由回执说明，无额外确认。无提交说明输入框和文件列表。
4. 「仅保存配置」不发消息。普通单击按已保存的配置发送。取消保留原配置。额度暂停期间可修改和保存配置，不能发送。沿用项目、源分支、Agent 的既有配置范围。切换 Agent 不自动发送。
5. 展开预览可核对将要发送的原文。会话记录发送方式、目标、同步选择和模拟收件回执。只确认提示词已送达模拟执行者，不产生真实提交、哈希或 PR。

## 软件与数据

沿用 quickCommit，增加可选 saveOnly。界面与 Mock 共享分支校验、提示词和目标名转换。读取旧版 origin/ 前缀或分支短名，新编辑的配置以短名保存。保留已保存的原始配置，预览与执行使用同一规则。每条发出的消息保存当时的配置副本，后续重配不改变历史记录。使用既有 SQLite v3 快照和回执，避免重复下发。仅保存不变更当前会话或排序。

## 验收计划

主流程覆盖同名推送默认值、下拉选择、预览同步步骤、只保存、重开复用、普通单击、Ctrl 重配、指定新分支并关闭同步、原草稿保留。通过已有效的模拟额度示例核对配置入口。对照明暗主题和短窗口。仅运行主流程单测。

## 本地结果

- 完成 npm ci、严格 TypeScript 构建、27 项主流程单测和 13 个契约事件回放。Go 与 SQLite 主流程、go vet、计划、冻结版 39 份参考、Windows x64 资源、便携 ZIP 与校验值均通过。
- Chromium 隔离存储下核对[改动总数](evidence/q27-browser/submit-ready.png)、[悬停说明](evidence/q27-browser/submit-hint.png)、[同名推送](evidence/q27-browser/submit-push.png)、[企业 PR 分支列表](evidence/q27-browser/submit-branches.png)和[同步预览](evidence/q27-browser/submit-preview.png)。仅保存后会话快照无变化。[重开悬停](evidence/q27-browser/submit-saved.png)显示 git mr、develop 和 rebase。
- 单击后当前 OpenCode 收到[同一提示词](evidence/q27-browser/submit-mr.png)，其他会话快照保持不变。在[小窗重配](evidence/q27-browser/submit-edit.png)指定 review/github-login 并关闭同步，[发送后](evidence/q27-browser/submit-sent.png)草稿保留。两种窗口下旧报告位于最新提示词上方，回执完整可见。[深色预览](evidence/q27-browser/submit-dark.png)取消时未追加消息。[额度暂停](evidence/q27-browser/submit-paused.png)时只保存配置，禁止发送。

## Windows 桌面结果

[Windows 回归 28771bf](https://github.com/tppioneer/Argus/actions/runs/50724896203)通过安装、升级、重开和 WebView2 与 SQLite 主流程。已校验 [199 张截图归档](https://github.com/tppioneer/Argus/actions/runs/50724896203/artifacts/17406381707)，SHA-256 为 `c30fe02779ec64b1c0a9a8dfb8ebb15252682842e16a6ad3966214153df8d14e`。安装包与便携包见[交付记录](21-windows-release.md)。

| 冻结设计 | Windows WebView2 · 模拟工作区 |
| --- | --- |
| ![H02C](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H02C-branches.png?raw=true) | ![目标分支](evidence/q27-windows/submit-branches.png) |
| ![H02E](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H02E-prompt.png?raw=true) | ![提示词](evidence/q27-windows/submit-preview.png) |
| ![H02G](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H02G-request.png?raw=true) | ![收件回执](evidence/q27-windows/submit-mr.png) |

- [工作区摘要](evidence/q27-windows/submit-ready.png)与[悬停提示](evidence/q27-windows/submit-hint.png)不占用额外对话宽度。[同名推送](evidence/q27-windows/submit-push.png)默认关闭同步。选企业 PR 并启用同步，仅保存，原会话不变。[重开后](evidence/q27-windows/submit-saved.png)普通点击复用配置。预览原文与收到的消息相同，只有当前会话新增请求和回执。
- 1000 × 600 窗口 Ctrl + 左键[修改目标](evidence/q27-windows/submit-edit.png)，关闭同步，核对[新回执和原草稿](evidence/q27-windows/submit-sent.png)。另核对[额度暂停时只保存](evidence/q27-windows/submit-paused.png)及[深色预览](evidence/q27-windows/submit-dark.png)。
- 演练采用 Codex 和 OpenCode 的模拟会话。图中分支、文件数量和提示词来自当前快照。未访问真实仓库、同步代码、提交或发起企业 PR。未开展实体键盘及多屏缩放测试。

下一步按 V0.5 对照聊天内的链接与默认打开方式。
