## ADDED Requirements

### Requirement: V3 统一窗口
客户端 SHALL 在两种主题复用中性界面变量及项目栏尺寸。
#### Scenario: 查看会话
- **WHEN** 打开项目内会话
- **THEN** 单行呈现项目、会话、状态、搜索和操作，更多菜单可访问低频操作
- **AND** 保持 Windows 窗口操控和模拟标识

### Requirement: 侧栏感知
侧栏 SHALL 基于 Argus 的真实执行状态提供带有文字说明的图标。
#### Scenario: 多会话并行
- **WHEN** 任务运行、等待回复、等待授权、完成或失败
- **THEN** 在原项目内区分其状态，空闲不显示活跃状态，完成提示随后淡出
