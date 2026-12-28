## ADDED Requirements

### Requirement: 对话正文排版一致

普通聊天和 Bot 对话 SHALL 使用 15px 字号与 27px 行高显示正文。

#### Scenario: 阅读普通会话和 Bot 消息
- **WHEN** 用户发送消息并阅读回复、列表、回执和总结
- **THEN** 两类对话的正文均为 15px / 27px，流式及完成态一致
- **AND** 项目列表与侧边栏保持原有排版
