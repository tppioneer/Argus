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

## WB-02 · 轻量投影

ReadBoard(id, cursor) 是只读操作。首次传空字符串，Reset 为真时以 Upserts 替换全部，之后按 Key 应用 Removed 与 Upserts，保留 Cursor 做下一次读取。Revision 对应台面配置，Total 统计成员。宿主仅缓存当前台面的轻量卡片，无变化不传卡片。会话变动使用提交序号，原生索引变动与成员修改主动失效缓存。持续观测不打开索引、加载历史或创建新进程。

Codex、OpenCode 普通 CLI 与 ACP、DSH、agy 和 ZCode 复用相同执行生命周期。只有原适配器支持的真实阻塞才进入答复流程，参考[可答复范围](130-session-observation.md)。仅同步的原端会话显示未知，仍保留来源。提交后阻止重复操作，回复写入管道或 resolved 时保持等待回执，直到同轮出现新的助手或工具进度，或明确结束。重启时根据原执行记录核对最后一轮，不恢复旧答复通道。

本地 Go 主流程通过 TestBoardMembership、TestLiveProfileUpgradeAndRestore 和 TestBoardTurnFlow。六条安装路径共用宿主测试数据，验证运行、提问、提交、继续、完成与单卡差量。这不代表六次真实模型调用。

## WB-03 · 入口与管理

真实和 Mock 共用工作台导航、表单、候选搜索和成员列表。按项目、Agent 或会话名搜索，显示跨台面关联提示。管理窗口允许改名、展开全部成员、取消勾选并保存，删除单独确认。空台面可从右上角管理。台面首次创建时展开侧栏分组，切换原会话仍使用各工作区已有导航。

## WB-04 · 自适应布局

使用 ResizeObserver 测量侧栏之外的逻辑尺寸，在工具栏与底部图例间计算双侧容量。完整卡高 154，紧凑卡最低 91，聚合卡高 158。手选模式允许滚动和缩放。成员顺序用于稳定卡位，等待起点只决定哪几条在聚合时单独显示。下钻和图例不改变总进度。使用 SVG 曲线与 CSS 动画，系统减少动画时保留线型与图标。
