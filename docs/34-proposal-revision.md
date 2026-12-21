# Q11 · 补充要求与新版方案核对

> 历史 Mock 记录，保留当时的交互和验收结论。后续产品按[新版原型与冲突裁定](63-my-bot-architecture.md)和[版本计划](02-roadmap.md#release-gates)实施。

依据 [R09](01-requirements.md)、[F08–F11](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/SCREENS.md#m09) 和原会话逐项审批流程。复用工作台现有审批卡和待处理中心。先在 Mock 走通新的用户动作，真实 Agent 能力仍保留在后续计划。

## 操作

- 在对话或待处理的方案卡上点击「补充要求，调整方案」。输入草稿独立于普通聊天输入框，Enter 发送，Shift + Enter 换行，输入法选词不触发发送。可以取消，编辑时不并列提供批准按钮。输入属于原请求，离开再回来可继续，关闭当前窗口后未发草稿丢弃。
- 在同一个会话和分析轮次中提交要求，保留旧报告。当前 Mock 用固定样例立即返回一版新报告。展示补充内容、版本、报告名、项目、原会话、分支与基线。初次三文件，后续示例两文件。不会理解任意文字或读写真实文件。
- 当未决方案被替换时，明确显示旧版失效。先看范围变化，再点「核对新版方案」展开本版文件。仅在这个版本、请求和基线下允许批准。切换到另一请求、另一入口或重启后重新核对。拒绝后的新一轮报告、首次审批不额外要求核对。核对操作本身不发送任何命令。
- 待处理中心保留「稍后处理」和「已处理」。本轮无待办时汇总这次在待处理中心作出的决定，区分补充、批准、拒绝和许可。决定回执与执行结果分开呈现。Esc 回到原位置。批准后才模拟修改，验证另行确认。

## 契约和存储

新增 revisePlan 命令，使用原请求和报告引用、原文件范围、独立 note 与 commandId。沿用单一快照事务，检查会话、分析轮次、请求修订、当前报告、基线和文件清单。仅在匹配时写入用户补充和新版报告，原版保留。report.replaces 指向原报告和版本，note 可选。新请求有独立 requestId 和 revision，旧命令不可答复新请求。Bot 原有任务按原报告或分析轮次关联新版，不增加子会话。旧数据库及无替换信息的历史记录继续使用原有结构。

## 验收

在独立 Mock 工作区按问题标题派发，保留聊天草稿，在待处理提交两行要求，核实两版、原线程及 Bot 活动。重开后核对新版文件、批准、单独验证，查看回执、结果与原批次。普通单元测试只演练成功主流程。补充 Chromium 与 Windows WebView2 证据，不调用外部模型。

## 本地结果

新装前端依赖，执行 npm run verify、go test 和 go vet，Windows GUI 与图标清单校验通过。17 项正常主流程和 13 个契约事件通过。新增单测从独立会话生成报告，关联到 Bot 后补充要求，核对原任务与 v2 绑定。便携 ZIP 的 SHA-256 为 `3b57c7c0857907fc700df5384a7dc787fc871d6b1444fb96a73b3fc26bdc30ae`。

Chromium 在独立用户存储中运行 `npm run verify:preview -- --revision`。从 Bot 标题进入原会话，在待处理[输入两行](evidence/q11-browser/revision-edit.png)，Shift + Enter 换行，Enter 发送。[新方案](evidence/q11-browser/revision-replaced.png)保留 v1，显示移出 scripts/check-login.ps1，批准按钮完整可见且尚不可用。未触发修改，Bot 原草稿保留，任务显示 v2。重开后[核对范围](evidence/q11-browser/revision-scope.png)只展开两个目标文件，工作区快照未变化。批准后单独许可验证，结果关联 v2。[本轮决定](evidence/q11-browser/revision-recap.png)单列许可和批准。原审批回执演练通过。20 组浏览器窗口及缩放仿真通过，实体系统 DPI 和输入法仍需单独核实。

## Windows WebView2 实拍与对照

[Windows 主流程 50676311378](https://github.com/tppioneer/Argus/actions/runs/50676311378) 在 5b28d3d 上通过。[126 张截图归档](https://github.com/tppioneer/Argus/actions/runs/50676311378/artifacts/17386931431) SHA-256 为 `a2ac6fc58a70fbeb44232678911e06fb5e0c6012375b18bdda9ef332c69a0552`。右栏为 Windows CI 原生宿主，在隔离用户目录下使用 SQLite 和模拟数据。沿用工作台的待处理中心。原型为订单问题 v2 到 v3，当前样例为登录问题 v1 到 v2。

| 冻结原型 | Windows 0.6.0.12 |
| --- | --- |
| ![F08 核对方案](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/F08-plan.png?raw=true) | ![登录问题初版方案](evidence/q11-windows/revision-plan.png) |
| ![F09 旧版失效](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/F09-stale.png?raw=true) | ![显示移出的脚本并禁用批准](evidence/q11-windows/revision-replaced.png) |
| ![F10 新版范围](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/F10-new.png?raw=true) | ![重开后重新核对两项](evidence/q11-windows/revision-scope.png) |
| ![F11 决定汇总](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/F11-done.png?raw=true) | ![本轮两次决定](evidence/q11-windows/revision-recap.png) |

在待处理[发送补充要求](evidence/q11-windows/revision-edit.png)，[Bot 原任务](evidence/q11-windows/revision-bot.png)更新为 v2，保留用户正在写的消息。关闭重开后原报告仍可读，核对范围不改变快照。批准后[命令许可](evidence/q11-windows/revision-permission.png)独立等待。允许本次后，[模拟验证](evidence/q11-windows/revision-result.png)仅关联 v2，子会话仍为一个。[Bot 活动记录](evidence/q11-windows/revision-activity.png)展示两个版本和后续决定。
