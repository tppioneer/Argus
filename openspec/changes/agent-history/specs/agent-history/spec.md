## ADDED Requirements

### Requirement: 第二执行者与本地历史
Argus SHALL 新会话可切换 Codex 和 OpenCode。设置查看原生诊断，配置 OpenCode 默认 provider/model 和本地 Codex 历史扫描范围。历史默认折叠，可移到项目列表。

#### Scenario: 第二执行者与本地历史
- **WHEN** 用临时本地兼容服务与真实 OpenCode CLI 发送并恢复会话，再按项目导入 Codex 历史
- **THEN** 同项目按最近会话混排。无原生能力时禁用相关操作。导入不改原有会话文件、不复制登录凭据、不自动连接模型。
