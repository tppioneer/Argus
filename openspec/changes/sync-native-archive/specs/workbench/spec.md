## ADDED Requirements

### Requirement: Explicit archive synchronizes the original thread
Argus SHALL 对有原生能力的绑定会话同步归档及恢复，按原生身份核对，保留历史和文件，只有两端确认后显示同步成功。不能确认时明确说明并允许重试。

#### Scenario: 归档再恢复
- **WHEN** 用户在会话菜单或批量入口选择归档，随后主动恢复
- **THEN** 原 ID 在两端的活动与归档列表间移动，保留原历史，恢复期间不发送消息
