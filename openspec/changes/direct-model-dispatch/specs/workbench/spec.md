## ADDED Requirements

### Requirement: Direct first turn
Argus SHALL 在输入框下方提前显示适用的独立工作区选项，自动轮询首发一次提交，运行中保留模型占用入口。

#### Scenario: 满载首发
- **WHEN** 用户勾选独立工作区并按 Enter 或点击发送且候选均被占用
- **THEN** 同一会话等待模型释放，无需再次确认。获得名额后按当时负载执行一次，写入仍须审批

### Requirement: Visible model choices
Argus SHALL 为 Codex 和 OpenCode ACP 显示当前产品的启用模型，单模型提供目录入口。

#### Scenario: 从单模型启用第二项
- **WHEN** 用户打开模型目录启用第二个模型并保存
- **THEN** 可用键盘或鼠标从完整可见且可滚动的菜单选择，发送采用选中项，长名称不挤占发送按钮
