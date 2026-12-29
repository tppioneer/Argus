## ADDED Requirements

### Requirement: 独立引导回执
Argus SHALL 跟踪 Antigravity 每个已发送请求。

#### Scenario: 生成中引导
- **WHEN** 用户直接引导或从队列转为引导，主请求先终止
- **THEN** 保持读取直到引导请求收束并展示最终输出，不自动重发

### Requirement: 后台提醒
Argus SHALL 用 Windows 任务栏标记未读完成会话，用系统通知提醒新增待决定项。

#### Scenario: 用户切到其他应用
- **WHEN** 失焦窗口的会话完成或需要决定
- **THEN** 完成按会话去重，决定只提醒一次，点击仅定位，不代替决定

### Requirement: 声明式主题
Argus SHALL 支持选择或导入本地装扮，默认关闭。

#### Scenario: 预览与保存
- **WHEN** 选择圣诞雪景或兼容自制包
- **THEN** 预览后可保存或取消，重开按已保存选择，互动不拦截正常操作
