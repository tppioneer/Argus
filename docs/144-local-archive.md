# SYNC-09 · 会话不可用提示和本地归档 · Windows 0.6.0.164

[需求 #63](https://github.com/tppioneer/Argus/issues/63) · [需求 #64](https://github.com/tppioneer/Argus/issues/64) · [OpenSpec](../openspec/changes/explain-and-archive-unavailable-sessions/design.md) · [项目同步](139-synced-session-management.md)

## 用户操作

- 鼠标指向侧栏、项目列表或工作台的不可用文字即可查看原因和下一步。原因来自本地状态分类，不显示 RPC 原文。未找到或未加载原会话不等于原会话已删除。
- 在侧栏点归档图标，或从项目会话行的「…」选择「归档会话」。已绑定并支持同步的正常 Codex 会话仍默认双端归档。若原会话暂不可用，可以直接选择「仅在 Argus 归档」。
- 同步失败时，先查看错误，再选择重试同步、仅在 Argus 归档或取消。原端写入后的回读不确定时，不断言原端已成功或已失败。批量结果按范围分组，可勾选仍符合条件的未归档项重新确认。
- 仅在本地归档的记录在「归档与回收 → 已归档」中有明确标记。恢复本地会话不会取消原端归档，继续对话仍需核对原线程。已明确跟随原端归档的会话仍在原客户端取消归档后同步。
- 本地归档保留历史、原线程关联和文件。此次新增的本地选项不会清理工作树。原有明确授权的独立工作区回收操作保持不变。

## 实现与验证

原侧栏悬停会隐藏状态以便展示快捷操作，项目页有的会话只有置顶入口。现将不可用标签固定在 Agent 图标旁，并复用会话菜单。未把用户当时无法点击的现象归因为单一原因。

单条按 Seq 复核，批量按预览令牌复核。同步失败后的选择绑定失败记录修订。ArchiveResult 以 ID 和 Scope（synced、local、failed、existing）报告每条结果，RetrySeq 只用于重新核对。变更中的记录需重新预览。SQLite 存储沿用会话 JSON，新标记 LocalArchived 缺省为 false。项目同步不覆盖显式的本地归档。

本地通过前端 32 项主流程、13 事件回放和 Go 主流程。TestLocalArchiveAndRestore 使用临时 SQLite 核对单条和批量、工作台关联、重启、同步及离线恢复。Chromium 使用真实前端组件与演示数据核对三处悬停、单条选择、失败后操作和批量结果。该演示未使用真实用户账号。Windows 打包与既有桌面流程由 CI 验收。
