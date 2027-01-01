# 我的 Bot · BEP 实施与验证

[分期](02-roadmap.md#bep) · [设计](../openspec/changes/bot-event-continuity/design.md) · [任务](../openspec/changes/bot-event-continuity/tasks.md) · [验收](../openspec/changes/bot-event-continuity/specs/bot-event-continuity/spec.md)

按版本记录已实现范围。Windows 安装、回环与发布以对应的 [Actions](https://github.com/tppioneer/Argus/actions/workflows/contracts.yml) 和 [体验版附件](https://github.com/tppioneer/Argus/releases) 为准。企业系统的权限和结果须另行实测。

### BEP-01 · 任务目标与本轮结果分离 · 0.6.0.229

任务独立记录目标和完成证据。任务列表与台面可区分本轮收齐、等待决定和交付核验。

旧批次升级沿用原任务和原线程，升级不重派任务，不凭本轮结束推断远端已合入。

Live v23 经升级快照迁移。bot_tickets 为目标状态源，Batch.save 同事务生成兼容投影。升级与恢复主流程核对原线程、执行、结果与业务证据。企业 MR 身份及跟进策略在后续阶段开放。

### BEP-02 · 执行履历与工作树占用 · 0.6.0.230

每轮执行独立记录原会话、任务、工作树和结果，升级从历史修订提取既有轮次。

持续跟进期间保留原工作树，限制同一任务和分支的并行写入。重启核对未完成的执行，不自动重发。

Live v24。复用执行身份校验、原会话追问和调度。升级恢复主流程核对 e1 与 s1，Go 主流程通过。来源驱动的续办和触发入口留给 P4、P5。

### BEP-03 · 统一事件收件与断点恢复 · 0.6.0.231

按事件来源、账号与修订保存反馈，支持分页确认、重放去重与原任务追问留痕。

事件和游标一起保存，重新打开后从上次确认处继续。

Live v25。TestEventPageAndResume 验证样本页落库、重启与同回执去重，Go 主流程通过。外部生产者在 P3 接入。

### BEP-04 · 按原任务处理证据与解释性追问 · 0.6.0.232

主控可区分追加材料、原任务追问和范围复核。纯材料保留来源，解释性问题交回原执行者。

询问上一次提交不再因命中“提交”而直接被拦截。只读追问禁止执行者写入、补测和再次交付。

复用 continue_task 增加 kind。保留项目、执行、会话与单号核对。TestExplainFinishedTask 和 Go 主流程通过。真实模型的意图准确率待联合验证。

### BEP-05 · 原执行者跟进队列与决定回传 · 0.6.0.233

原任务可在执行期间接收补充追问，支持引导时按权限投递，其余在原执行者空闲后按序处理。

任务决定关联原请求和原任务，沿用同一回执与结果汇总。中途重启不盲目重发。

沿用 ResolveDecision、业务决定、原有条件唤醒与只读汇总。新增持久排队，领取前复核执行身份、任务与名额。Go 主流程通过，多提供方真实登录仍待验证。

### BEP-06 · 本机事件源管理 · 0.6.0.234

设置 → 工具与技能 → 事件源支持预览本机 ZIP 包、核对摘要与声明权限，安装后默认停用。

独立管理生产者进程和原生 Agent 配置。停用切断接收，卸载保留历史记录。

Live v26。受信的 stdio 入口使用 Windows Job Object，重装须先停用并确认摘要。TestSourceInstall 核对安装与卸载。前端 37 项、13 个回放及 Go 主流程通过。独立外挂在下一项开放。

### BEP-07 · 企业 IM 外挂与接入样例 · 0.6.0.235

允许现有 IM 外挂通过本机配对文件连接事件源，提供 Go 托管样本及 PowerShell 接入说明。

每个实例独立认证，重新配对或停用后旧令牌失效。界面不显示令牌。

[插件接入说明](../examples/event-source/README.md)。Windows 交叉编译、两种生产者样本、真实本机 HTTP 回执、前端与 Go 主流程通过。DPAPI 和实际企业登录需 Windows 现场核对。
