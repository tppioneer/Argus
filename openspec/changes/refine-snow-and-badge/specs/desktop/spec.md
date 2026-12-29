## MODIFIED Requirements

### Requirement: 雪景交互
Argus SHALL 根据落雪和指针运动连续更新积雪。
#### Scenario: 扫过左侧雪堆
- **WHEN** 用户横向拨过左侧积雪后移开
- **THEN** 雪粉沿运动方向扬起、回落，雪面有柔和的起伏和推积，右侧只受自然降雪影响，消息区仍可交互

### Requirement: Windows 完成角标
Argus SHALL 在任务栏叠加黑底白字未读数。
#### Scenario: 后台依次完成多个会话
- **WHEN** 会话产生新的未读结果
- **THEN** 角标按系统小图标尺寸显示抗锯齿数字，读完时清除，保留原有通知行为
