## ADDED Requirements

### Requirement: 输入候选与发送分离
系统 SHALL 在普通会话按当前项目、执行者、线程列出已支持的操作，在首发前提供可核实的候选。

#### Scenario: 输入并选择
- **WHEN** 用户输入 /、$ 或 @ 后用方向键和 Enter 选择
- **THEN** 只插入可移除标签或打开相应控件，Esc 关闭，输入法选词不发送，正常 Enter 发送、Shift+Enter 换行

### Requirement: 文件引用送达
系统 SHALL 将工作区相对路径写入实际模型输入，保留显式附件独立行为。

#### Scenario: 排查订单筛选
- **WHEN** 用户选中技能及两个工作区文件，随后发送或排队
- **THEN** 对照消息中的路径和原生输入，确认两条路径均保留且未自动附加正文，队列执行前重新验证

### Requirement: 原生能力与切换
系统 SHALL 分开处理原生操作、技能和 Argus 本地快捷操作，沿用既有会话绑定、权限及一致性校验。

#### Scenario: 变更执行者
- **WHEN** 用户从 Codex 新建草稿切换至 ZCode
- **THEN** 保留正文和同项目文件，提示未确认可用的原端标签已移除，展示 ZCode 当前候选

#### Scenario: 连接原生会话
- **WHEN** OpenCode 或 Antigravity 推送可用命令，或 DSH 提供可显式调用的技能
- **THEN** 按会话显示有效候选，选择后通过原生格式下发，未收到能力回执时保留本地操作
