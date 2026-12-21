## ADDED Requirements

### Requirement: 只读连接中的 MCP 隔离
宿主 SHALL 保留用户本机 Codex 配置，在当前线程内禁用 MCP，核对每一页运行状态后再发送或恢复。

#### Scenario: 已配置 MCP 的用户发起只读对话
- **WHEN** 用户在已配置 MCP 的本机 Codex 上发送文本
- **THEN** 只读线程获得独立覆盖，清单中已禁用记录不妨碍流式回复、引导与排队，本机 MCP 服务没有收到请求

#### Scenario: 用户恢复原会话
- **WHEN** 用户重开 Argus 并选择续聊
- **THEN** 对当前目录重新读取有效配置和应用线程覆盖，核对后恢复原线程，历史消息不重发，磁盘配置保持原样
