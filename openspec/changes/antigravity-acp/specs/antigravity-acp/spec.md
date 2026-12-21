## ADDED Requirements

### Requirement: Antigravity 独立登录与原会话交互
Argus SHALL 按指定路径、PATH 和常用安装目录识别 agy。显示专用登录命令和账号可见模型。只有明确引导才投递当前轮，普通发送仍排队。单次只读许可与业务表单在待处理答复。

#### Scenario: Antigravity 独立登录与原会话交互
- **WHEN** 通过官方 agy 完成握手和身份诊断，用独立协议样例核对表单、单次答复、引导和停止
- **THEN** 未登录、无模型或权限配置无法核对时仅保留诊断及历史。官方账号实机单独列出。
