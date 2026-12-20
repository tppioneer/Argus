# Q08 · 专注提醒与回到原位置

沿用 [V0.3 计划](02-roadmap.md)和冻结的 [F04–F06、F12、F13](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/SCREENS.md#m09)。本项只负责会话审查中的注意力和待处理衔接。批量项目确认和 Bot 活动记录独立核对。

## 交互

- 标题栏的「专注中」采用共用下拉菜单。默认「在工作间隙提示」，另一个选项为「持续显示摘要」。在设置的「通知与专注」也能选择，点击应用后生效。只影响工作台内展示，系统通知、声音和自动跳转均关闭。
- 只读代码和修复差异可以点击行号定位，底部提供「标记已查看」。标记只属于当前会话的这条消息或这次修复中的此文件，不代表接受变更。无需输入、悬停或定时器来判断用户是否空闲。
- 计入其他会话的待回答、方案及命令许可，按请求身份和修订号区分。普通进度只更新任务行。出现可提醒的请求时，在输入框上方汇总，不移动焦点。持续显示时随当前请求更新。在工作间隙模式中，仅在明确标记时采集已有请求。若同一 Bot 批次中至少两个后台任务尚未完成，且所有剩余任务都在等待用户，也可提前显示一次，排队和运行中的任务阻止提前提醒。
- 「稍后再看」只收起当前这些请求的提醒，待处理保留原项。下一次主动标记文件时可以再看。切换会话、返回工作台或其他任务完成时不重复弹出同一批提前提醒。「现在处理」打开已有待处理页，Esc 回来时保留代码行、滚动、草稿及选择范围。所有业务决定仍逐条在原请求办理。文件已查看、标记行及已收起列表仅在当前窗口保存。

## 契约和存储

偏好增加 continuousSummary 布尔值，默认 false。标题栏复用 SavePreferences，设置与主题共用一次保存。Go SQLite 将 ui_settings 扩为版本 3，迁移 1、2 之前在 db 下为来源版本创建独立快照。升级安装本身不触碰数据，首次启动执行迁移。升级后的数据库不能直接降级。对话与审批沿用现有 ArgusPort。提醒不发消息，不修改任务，关闭应用不保留未提交草稿。

## 主流程验收

前端仅验证正常的工作间隙与同一批次请求汇总。Go 验证正常的偏好保存、重开及升级。Windows 验收用独立样例，保留草稿、标记行，核对工作间隙、稍后、持续显示、Esc 返回和重开偏好。检查整批都等待时的一次性摘要。保持默认环境，无真实通知或 Agent。

## 本地记录

- 在 frontend 执行 `npm run verify:preview -- --focus`。Chromium 在隔离存储中查看[提醒时机](evidence/q08-browser/focus-policy.png)，选择 Hero.tsx 第 12 行，标记已查看后出现[工作间隙摘要](evidence/q08-browser/focus-break.png)。进入待处理并按 Esc，源代码行、滚动、草稿反向选区与业务快照均保持一致。
- 另起两个 Bot 子任务，回到输入区。整批都等待时[合并提示](evidence/q08-browser/focus-stalled.png)，输入焦点保留。选择稍后后从侧栏打开并关闭待处理，没有重复提醒。改为持续显示后重开，在 1000 × 600 保留摘要和底部输入框。
- 15 项前端主流程和 13 个事件回放通过。SQLite 新建、从版本 1 和 2 升级、分别从备份恢复、偏好读写均通过。go vet 和 Windows x64 GUI 构建通过。Q08 未接入真实 Agent 或 Windows 系统通知。

## Windows WebView2 实拍与对照

[Windows 主流程](https://github.com/tppioneer/Argus/actions/runs/50669508508)在 c06ced6 上通过。取回的[整套 105 张截图](https://github.com/tppioneer/Argus/actions/runs/50669508508/artifacts/17383776411)归档 SHA-256 为 `73c2a14d256215317d0fe797bfa88aa64db8a91f37243316d1f2b403b0404810`。以下七张来自原生验收宿主，使用隔离数据库和 Mock 业务。实际沿用右侧代码页，选中 Hero.tsx 第 12 行，原型里的源码在左侧，样例内容和位置有差异。

| 冻结原型 | Windows 0.6.0.9 |
| --- | --- |
| ![F05 提醒策略](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/F05-policy.png?raw=true) | ![标题栏下拉菜单](evidence/q08-windows/focus-policy.png) |
| ![F06 工作间隙](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/F06-pause.png?raw=true) | ![标记后显示摘要](evidence/q08-windows/focus-break.png) |
| ![F13 整批等待](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/F13-blocked.png?raw=true) | ![整批提醒并保留焦点](evidence/q08-windows/focus-stalled.png) |

对照[阅读中](evidence/q08-windows/focus-read.png)和[从待处理返回](evidence/q08-windows/focus-back.png)可见同一行和草稿选区。通过[设置页](evidence/q08-windows/focus-settings.png)应用持续摘要后，[重启窗口](evidence/q08-windows/focus-restored.png)仍显示摘要和底部输入框。此次验证不覆盖实体设备上的输入法与系统缩放。
