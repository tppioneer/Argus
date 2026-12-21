# Q10 · Bot 后台任务与活动记录

> 历史 Mock 记录，保留当时的交互和验收结论。后续产品按[新版原型与冲突裁定](63-my-bot-architecture.md)和[版本计划](02-roadmap.md#release-gates)实施。

依据 [V0.3 工作顺序](02-roadmap.md)、[F01–F03](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/SCREENS.md#m09) 与冻结的 focus/queue.ts。在 Q09 的项目确认之后操作。按当前 Bot 汇总，项目在派发前已选定，每个子会话的业务决定仍需分别处理。

## 界面

- 在 Bot 对话内打开「后台任务」，重用内容宽度。顶部优先显示待决定数，横条与文字同时给出等待决定、执行中、待派发和已结束数量。先列待办，再按需展开所有任务。标明任务、来源项目、会话和阶段。进度查询不计任务。
- 「查看待处理」和单项核对都带当前 RequestRef 进入原待处理页，按 Esc 回到概览。这里没有批量授权。其他任务可打开来源会话。展开或关闭活动记录不触发命令，后台不发逐项弹窗，关闭概览回到原对话与输入草稿。
- 当前 Bot 的「活动记录」显示最近的任务阶段变化，保留发生顺序、时间和标题，区分报告待确认、获批后修复、命令待许可、验证结果。模型选择原因继续在调度记录中查看。旧快照有当前状态但无历史时间时不补造活动。

## 调度、接口与存储

- 按冻结原型默认开启「待处理积压时，放慢新任务派发」。开关按 Bot 保存，作用于各个批次内部的自动轮询。一个批次至少有两个独立待决定请求且仍有执行项时，暂缓其余自动分发。已有任务照常运行。待决定减少或最后一个执行项结束即重新计算，允许继续派发。其他批次独立计算，串行任务仍按原顺序推进。
- relayPace 携带 botId 和 enabled。relayRelease 携带 botId、batchId 和 index，只对那一项解除节奏限制，仍等模型空闲。两种操作不更改用户授权、工作区或重启后暂停的队列。重启后未派发的一次放行不沿用。
- 在现有 SQLite 工作区快照中增量保存 relay.unpacedBots、任务的 release 和 activity。用 seq 与时间标记活动，每项仅保留最近 12 条，按当前 Bot 选最近 20 条展示。只在业务状态改变时追加，不记录流式分片、草稿和命令正文。旧库无需新增表。相同决定通过会话、轮次、请求和修订定位。
- Mock 阶段仍以隔离工作区和模拟回执演练，无真实 Agent、MCP、系统通知或仓库操作。

## 验收设计

在正常流程中派发多个标题，核对先并发、后积压、按空位继续派发。核实一次放行及开关保存。检查概览、清单、小窗活动记录、待处理回跳和输入草稿。单独处理一个申请并收集结果。重启对照批次、活动和偏好。保留 Chromium 与 Windows WebView2 两类截图，分别记录验证范围。

## 本地结果

在 frontend 先执行 npm ci 和 npm run verify，随后运行 Go 存储主流程与 go vet，最后使用 scripts/windows/package.ps1 生成 0.6.0.11 便携 ZIP。16 项成功主流程和 13 个契约事件回放通过。新增单测在五项同批自动轮询中核对单次放行、运行项结束后继续派发、原会话的待审批报告与重开活动。Windows x64 GUI、清单、图标、压缩包与 SHA-256 校验通过。便携 ZIP 摘要为 `96ad772694d99d588b9c5da6b6f3eb37cb24fc6289e3d1957c1f0f98bb5a1a52`。

执行 `npm run verify:preview -- --overview`。独立 Chromium 工作区在[同一批中暂缓两项](evidence/q10-browser/overview-paced.png)，一项继续执行，两项待用户决定。待派发的任务在运行项结束后继续，最终[五项均返回方案](evidence/q10-browser/overview-all.png)。从概览核对第一项并返回，关闭放慢派发后回到输入框，原草稿与反向选区一致。进入第一条会话批准模拟修复，再单独允许本次验证。[活动记录](evidence/q10-browser/overview-events.png)保留修复、命令待许可及测试结果。[1000 × 600 小窗](evidence/q10-browser/overview-compact.png)下按 Esc 仅收起活动，快照无变化。重开后同一工作区保留开关和活动。

本次使用五条标题，冻结原型为八条，原型内可共享的项目选择由 Q09 在提交前完成。本轮的业务决定仍按真实请求数量显示。测试输出和模型负载为模拟数据。

## Windows WebView2 实拍与对照

[Windows 主流程 50673943524](https://github.com/tppioneer/Argus/actions/runs/50673943524) 在 dcd3293 上通过。[117 张截图归档](https://github.com/tppioneer/Argus/actions/runs/50673943524/artifacts/17385676849) SHA-256 为 `c51a5ad830e5b3e6c8a6728533e0dbb1f0c51389d6438251e50a55333433b23a`。以下右栏来自原生验收宿主，项目和任务为 Mock。样例使用 5 条已选项目的标题。左栏为 8 项任务、含待选项目的冻结演示，保留原链接。

| 冻结原型 | Windows 0.6.0.11 |
| --- | --- |
| ![F01 概览](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/F01-overview.png?raw=true) | ![两项待决定，一项执行中，两项暂缓](evidence/q10-windows/overview-paced.png) |
| ![F02 全部任务](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/F02-all.png?raw=true) | ![展开五条独立子会话](evidence/q10-windows/overview-all.png) |
| ![F03 活动](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/F03-events.png?raw=true) | ![逐项授权与验证记录](evidence/q10-windows/overview-events.png) |

[开始轮询](evidence/q10-windows/overview-running.png)后依次取得空位，最终[五项都在等待审批](evidence/q10-windows/overview-summary.png)。进入待处理时定位到第一条的当前请求，返回 Bot 时草稿及反向选区一致。只在原会话批准一项并单独确认模拟验证。[小窗口](evidence/q10-windows/overview-compact.png)收起记录未改变业务快照。[重启后](evidence/q10-windows/overview-restored.png)读回的 SQLite 工作区与关闭前一致，包括四项未决和已关闭的放慢派发选项。单项放行由 Mock 主流程单测覆盖，本轮 Windows 图展示自动补位。
