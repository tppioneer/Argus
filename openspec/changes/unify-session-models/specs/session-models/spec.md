## ADDED Requirements

### Requirement: Agent 模型能力
Argus SHALL 通过安装和原会话提供的模型能力决定选模入口，五款 Agent 共享模型偏好、负载轮询与回复归属。

#### Scenario: 从指定模型切到轮询
- **WHEN** 用户在支持切换的空闲独立会话选择自动轮询并主动发送
- **THEN** 按已启用的当前产品模型池分配空闲模型或等待，沿用原线程、草稿和历史模型标记

### Requirement: DeepSeek Harness 续聊
Argus SHALL 从 ACP 返回的模型配置读取供应商和模型，在原会话内切换并核验值。

#### Scenario: 关联后指定另一模型
- **WHEN** 原会话恢复并选定另一已公布模型
- **THEN** 在原 sessionId 调用 session/set_config_option，确认后才下发下一轮

### Requirement: ZCode 续聊
Argus SHALL 在相同工作区和会话内选择完整目标模型并验证回执。

#### Scenario: 轮询到有推理档位的模型
- **WHEN** 轮询选中不同的可用模型
- **THEN** 按目标模型声明补全档位，调用 session/setModel 并核实订阅快照后发送，保留前序问答
