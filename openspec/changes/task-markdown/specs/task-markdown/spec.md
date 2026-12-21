## ADDED Requirements

### Requirement: 任务详情与来源阅读一致
Argus SHALL 在正文前保留打开来源会话入口，按来源编号并列出验收点。回答与原会话共用 Markdown 组件，标题、列表、段落、代码和局部横滚表格均可读。

#### Scenario: 任务详情与来源阅读一致
- **WHEN** 在 Windows 展开合并第 1、6 单的任务，核对来源与验收点并进入原会话
- **THEN** 两处的富文本结构及内容一致，宽表不改变聊天窗口宽度
