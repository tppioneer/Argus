# Q09 · 按项目分组派发

> 历史 Mock 记录，保留当时的交互和验收结论。后续产品按[新版原型与冲突裁定](63-my-bot-architecture.md)和[版本计划](02-roadmap.md#release-gates)实施。

对应 [V0.2 的项目确认](02-roadmap.md)和 [F07](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/F07-scope.png)。在当前 Mock 流程里，Bot 派发前即可明确项目。把选择放在已有「核对来源与项目」对话框，避免先创建无所属项目的子会话。原型的右侧待处理页适用于运行中才发现项目缺失的情形，本次没有增加后台请求类型。

## 需求与界面

- 多行输入默认全部勾选，沿用输入框下的可选项目和逐行下拉。两条以上独立分析可统一选择项目。统一选择即刻更新勾选的独立项，仍可逐项调整。关联报告展示原项目、报告和会话，不能重定向。
- 取消勾选的项本次不发送。显示将分发的条数以及留在草稿的条数。只校验本次勾选项，有项目且来源有效才可提交。取消对话框保留输入全文。长列表只滚动中间区域，确认按钮始终可见。
- 成功后，按原顺序将未发送的标题或路径留在当前 Bot 输入框，可再次确认另一个项目。切换 Bot 时草稿分开，重启前应自行保存未发送内容。勾选和项目分配只在这次核对中有效。
- 所有新任务仅获准模拟分析。以前已关联的报告仍需原会话逐项批准，命令另行确认。未登记路径仅作标题，绝不读取本地文件。

## 软件设计和接口

前端按行序号保存选择，避免同名标题互相覆盖。将选中行投影为已有的 RelayInput，将未选行还原为草稿文本。relaySubmit 的 text 与 items 均只包含本次发送的行。进度问题继续发送原始问题与空数组。成功回执后仅当原 Bot 草稿仍匹配时替换为剩余文本。沿用现有 SQLite 快照与调度契约，无新增持久化字段。取消勾选不会创建会话、排队或产生待处理请求。

## 主流程验收

两个已打开项目，输入三条标题。留下第三项，批量选择第一项目，核对发送两行、原稿留下第三行。再次进入核对，给剩余一行指定第二项目，验证三个独立会话各自的来源、项目和待审批状态。重开后核对两批次。另沿用既有报告与标题混合的回归，检查报告原项目保持不变。演练全程使用模拟工作区。

## 本地验证记录

执行 `npm ci`、`npm run verify` 和 `npm run verify:preview -- --scope`。15 项前端主流程、13 个事件的契约回放、Go SQLite 主流程、go vet、Windows GUI 文件校验均通过。便携包 SHA-256 为 `642ca739d149c167b7505c2b10127185aa0826fadbd769ac65e60885f8bc4c2c`。

Chromium 预览在独立存储中完成两次打开。[1000 × 600 选择](evidence/q09-browser/scope-small.png)中，头两项指向 Orbit Web。核对第一批输入里只有两行，[第三条仍在草稿](evidence/q09-browser/scope-draft.png)。为它指定 Nova API 后，共有[三个待审会话](evidence/q09-browser/scope-routed.png)，项目次序和标题均相符。重开后业务快照相同。演练中没有修改或执行命令。

原有工作台主流程在 Chromium 再次通过。[深色模式混合输入](evidence/q09-browser/bot-review.png)中，Orbit Web 报告仍绑定原会话，另两行各自在 Nova API 分析。该流程还覆盖单独选择项目、串行分发、原会话结果以及重开后的任务关联。

## Windows WebView2 实拍与对照

[Windows 主流程 50671351084](https://github.com/tppioneer/Argus/actions/runs/50671351084) 在 d27c5ae 上通过。[110 张截图归档](https://github.com/tppioneer/Argus/actions/runs/50671351084/artifacts/17384108429) SHA-256 为 `8744301fbfb371a4e0515e86bea75813537a6c86d57ffb8f14c28cbbed73a4a7`。本表保留冻结原型的远端引用。当前 Mock 在派发前核对，采用同一对话框内的项目下拉框。运行中补选项目的侧栏留在原型中。

| F07 冻结原型 | Windows 0.6.0.10 |
| --- | --- |
| ![待处理分组](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/F07-scope.png?raw=true) | ![派发前选择](evidence/q09-windows/scope-picked.png) |

| Windows 派发与结果 | Windows 草稿与重开 |
| --- | --- |
| ![小窗口勾选两项](evidence/q09-windows/scope-small.png) | ![第一批派发后的剩余草稿](evidence/q09-windows/scope-draft.png) |
| ![第二批发往 Nova API](evidence/q09-windows/scope-routed.png) | ![重开后项目与待审状态](evidence/q09-windows/scope-restored.png) |

[深色模式已有报告与两条标题](evidence/q09-windows/bot-review.png)复用原会话，两个独立项使用另一个项目。原生验收宿主在独立 Windows 用户目录的 SQLite 中比对重启前后完整业务快照。未发送草稿只在当前窗口保留。所有项目和分析仍使用 Mock。

## Q18 补充

[画面 54](41-bot-project.md)增加同批补选。未勾选的标题仍留在草稿，勾选后选择「先分发」则把缺少项目的标题保存在原批次内，重开后可在对话或后台任务中指定项目。报告继续按 [Q17](40-external-reports.md) 单独确认。
