## ADDED Requirements

### Requirement: 原生权限
Argus SHALL 沿用原生权限，并将授权请求仅回送原执行者。

#### Scenario: 执行中需要授权
- **WHEN** 普通对话或子任务收到原生授权请求
- **THEN** 显示来源、目录、操作和原始授权范围，等待用户选择后回传一次

### Requirement: 发送状态
Argus SHALL 区分连接、发送和执行。

#### Scenario: 子任务连接
- **WHEN** Codex 在首轮发送前读取账号
- **THEN** 显示正在连接，未发送时不推断任务结果，保留手动重试入口

### Requirement: Bot 列表
Argus SHALL 先展示卡片并保留用户指定的并发值。

#### Scenario: 管理 Bot
- **WHEN** 用户创建并打开一个并发为 2 的 Bot，之后返回列表并确认删除空闲 Bot
- **THEN** 并发设置生效，列表移除卡片，原任务仍保留

#### Scenario: 跨对话统计和并发调整
- **WHEN** 用户在列表查看一个 Bot 并打开更多菜单
- **THEN** 卡片按任务 ID 去重展示五类状态、实际占用与上限、历史对话数，仅在没有活动批次时可在卡片菜单修改上限，对话页仅保留任务进度

#### Scenario: Codex 请求 MCP 调用许可
- **WHEN** 原线程以 mcpServer/elicitation/request 请求执行具体 MCP 工具
- **THEN** 宿主核对线程和轮次，显示服务、工具与参数，仅在原生声明支持时提供会话或持久许可。单次允许不携带持久化选项，不替用户填写其他表单

#### Scenario: Windows 原生窗口检查
- **WHEN** 展开创建 Bot 的高级选项，或在列表打开卡片菜单
- **THEN** 表单内容独立滚动，底部操作完整可见，更多按钮位于卡片右上角内部，不受聊天正文样式影响
