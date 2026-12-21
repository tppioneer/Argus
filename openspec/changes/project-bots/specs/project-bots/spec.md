## ADDED Requirements

### Requirement: 项目绑定与首页示例
Argus SHALL 从我的 Bot 创建和切换，选定唯一项目与宿主，分别编辑主控、子执行者的提示和工具引用。示例可新增、编辑、隐藏和排序，点击只另起一行填入当前草稿。

#### Scenario: 项目绑定与首页示例
- **WHEN** 创建本机 Codex 项目助手，调整示例并重新打开
- **THEN** 绑定不随子 Agent 变化，取消编辑不覆盖原卡片，点示例不调用模型。
