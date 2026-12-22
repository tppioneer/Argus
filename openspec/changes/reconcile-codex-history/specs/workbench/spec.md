## ADDED Requirements

### Requirement: Reconcile native thread state
Argus SHALL 在恢复时识别 Codex 原线程状态，与本地归档独立。明确删除仅保留本地历史，未知状态可重试。不得据缺失记录推断删除或自动新建、重发和清理。

#### Scenario: 原线程取消归档
- **WHEN** 用户在 Codex 取消归档并在 Argus 主动重新核对
- **THEN** 恢复同一个 ID 的会话，侧栏、搜索和详情同步显示状态

### Requirement: Import current Codex history
Argus SHALL 按已选择项目范围导入 Codex 新旧对话，仅保留用户和助手的可读消息。

#### Scenario: 同一轮有两种记录
- **WHEN** 用户在设置中保存并导入同时包含 response_item 和 item_completed 的记录
- **THEN** 同一消息只展示一次，按顺序生成只读会话，重复导入不新增副本，未解析的匹配文件有提示
