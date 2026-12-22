## ADDED Requirements

### Requirement: Cross-project pinned sessions
Argus SHALL 跨项目单独展示置顶会话，保留会话标识、草稿与执行提示。侧栏允许直接置顶、归档和编辑项目。

#### Scenario: 不切换当前会话的行操作
- **WHEN** 用户在 A 会话操作 B 行的置顶、取消置顶、归档或项目编辑
- **THEN** B 最多出现一次，折叠项目不影响置顶区，A 草稿保持，项目编辑不改变原始目录
