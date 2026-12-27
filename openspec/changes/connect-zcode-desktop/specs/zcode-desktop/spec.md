## ADDED Requirements

### Requirement: 桌面运行时
Argus SHALL 自动识别完整桌面安装并复用原生模型配置。

#### Scenario: 用户已配置两个模型
- **WHEN** 用户仅安装 ZCode 桌面版并已配置两个自定义模型
- **THEN** 同一个 ZCode 入口提供两款可选模型，无需安装其他 CLI 或导入密钥

### Requirement: 原会话互通
Argus SHALL 按原生工作目录及会话 ID 恢复历史和流式对话。

#### Scenario: 跨客户端继续
- **WHEN** 桌面完成一轮并释放会话，用户从对应项目在 Argus 续聊
- **THEN** 校验最新历史后只提交一次，桌面可在原 ID 下看到新增消息

### Requirement: 运行边界
Argus SHALL 按会话检查占用，个人对话与 Bot、探测分离。

#### Scenario: 同时打开桌面
- **WHEN** 桌面正在使用其他会话
- **THEN** 目标空闲会话可以继续，Bot 和探测不产生个人历史
