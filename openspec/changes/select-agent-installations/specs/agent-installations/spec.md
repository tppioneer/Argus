## ADDED Requirements

### Requirement: 公共 CLI 发现
Argus SHALL 通过统一的本机路径解析和产品适配器发现五款 Agent 的所有受支持安装。

#### Scenario: 用户已有独立版和 npm 版
- **WHEN** 用户从真实设置重新检测
- **THEN** 列出不同原生路径及其版本，重复入口合并，保留可识别的带平台名的 Codex 独立程序

### Requirement: 自动选择与会话绑定
Argus SHALL 依据真实协议能力为新会话选择程序，并保持旧会话路径。

#### Scenario: 多版本选择
- **WHEN** 多个安装共存且优先程序不能提供该通道的对话能力
- **THEN** 自动采用首个兼容程序，显示其他版本的检查结果，不改已保存的手动路径

#### Scenario: 恢复本地会话
- **WHEN** 用户恢复既有会话
- **THEN** 仅检查原程序，不自动替换或重发消息
