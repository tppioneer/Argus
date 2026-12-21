## ADDED Requirements

### Requirement: 按当前 Bot 的绑定项目展示导航
Argus SHALL 我的 Bot 单独高亮，标题栏显示绑定项目及当前助手。普通会话恢复自己的路径和高亮，切换历史批次不会改变绑定。

#### Scenario: 按当前 Bot 的绑定项目展示导航
- **WHEN** 从新会话进入我的 Bot，创建巡检助手，打开来源会话再返回
- **THEN** 面包屑、输入区和侧栏与当前页面一致。
