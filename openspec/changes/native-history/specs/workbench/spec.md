## ADDED Requirements

### Requirement: Link native histories by identity
Argus SHALL 只在用户选择的可用项目下手动发现、关联及刷新外部会话。原生身份按产品、存储和会话 ID 唯一，固定工作目录、原安装及来源，不携带凭据。
#### Scenario: 在项目中关联会话
- **WHEN** 用户在设置选择 Agent、范围并勾选会话
- **THEN** 关联结果默认折叠在项目历史，允许提升、置顶、刷新及解除，不删除原端数据
#### Scenario: 升级已有 Codex 记录
- **WHEN** 重新核对同一原生 ID、来源、目录与文本成功
- **THEN** 复用旧本地 ID 和展示状态，开放原会话续聊

### Requirement: Resume a native conversation
Argus SHALL 使用原会话 ID 发送新输入，核实执行限制，按运行时能力显示回放范围。不能创建替代线程或自动重发旧消息。
#### Scenario: 原端与 Argus 顺序交接
- **WHEN** 原端完成第一轮，用户在 Argus 继续第二轮后回到原端
- **THEN** 原端可继续该会话，在支持回放时 Argus 刷新只补充一次新增消息
