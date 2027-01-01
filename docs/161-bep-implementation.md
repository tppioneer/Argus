# 我的 Bot · BEP 实施与验证

[分期](02-roadmap.md#bep) · [设计](../openspec/changes/bot-event-continuity/design.md) · [任务](../openspec/changes/bot-event-continuity/tasks.md) · [验收](../openspec/changes/bot-event-continuity/specs/bot-event-continuity/spec.md)

按版本记录已实现范围。Windows 安装、回环与发布以对应的 [Actions](https://github.com/tppioneer/Argus/actions/workflows/contracts.yml) 和 [体验版附件](https://github.com/tppioneer/Argus/releases) 为准。企业系统的权限和结果须另行实测。

### BEP-01 · 任务目标与本轮结果分离 · 0.6.0.229

任务独立记录目标和完成证据。任务列表与台面可区分本轮收齐、等待决定和交付核验。

旧批次升级沿用原任务和原线程，升级不重派任务，不凭本轮结束推断远端已合入。

Live v23 经升级快照迁移。bot_tickets 为目标状态源，Batch.save 同事务生成兼容投影。升级与恢复主流程核对原线程、执行、结果与业务证据。企业 MR 身份及跟进策略在后续阶段开放。
