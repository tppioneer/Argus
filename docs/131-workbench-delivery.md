# 工作台 V3 · WB-01 至 WB-05

[原型验收地图](129-workbench-v3.md) · [来源能力](130-session-observation.md) · [OpenSpec](../openspec/changes/add-session-workbench/tasks.md)

## WB-01 · 存储和身份

真实工作区使用 codex.db 的版本 16，升级复用 profile.Upgrade 的整库备份、事务和恢复流程。15 → 16 仅增加 boards 和 board_members，旧库不生成演示台面。保存时使用 revision 核对，名称、手动视图和有序成员一起提交。删除只操作这两张表。Mock 端口在当前演练浏览器的 argus-mock-boards-v1 独立存储，仅接受模拟快照中的会话。

本地会话用 s/ 加会话 ID，原生索引与已绑定会话用 i/ 加现有 indexKey。复用 native_bindings，不复制正文。旧版 Codex 绑定升级时在会话事务里重写成员引用，取较早卡位。不可用引用仍可以从管理窗口移除。

| 宿主方法 | 主流程示例 |
|---|---|
| ListBoards() | 首次返回空数组，后续按创建顺序返回台面 |
| BoardCandidates() | 按宿主当前项目和会话范围返回轻量候选。前端按名称及项目筛选，避免重复拉取 |
| SaveBoard(board) | 创建传 `{"ID":"","Name":"产品研发","View":"auto","Revision":0,"Members":[]}`。用返回值中的 ID 和 Revision 更新，Members 传候选 Key 的有序数组 |
| DeleteBoard(id, revision) | 仅移除对应台面。原会话、同步配置和执行不受影响 |

UI 使用一条 SaveBoard 完成改名和关联变更。进入本地会话沿用原导航，索引由用户点击后交给 OpenIndexed 核验，无新授权端口。
