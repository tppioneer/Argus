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
