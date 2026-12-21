## ADDED Requirements

### Requirement: Windows 工作树与 ZCode 实际权限核对
Argus SHALL 保留用户确认的文件内容与命令，并在 ZCode 诊断中按实际权限显示能否只读分析。

#### Scenario: Windows 工作树与 ZCode 实际权限核对
- **WHEN** 复跑两个工作树的审批、测试及选定分支补推，使用从固定源码构建的 ZCode CLI 对接本机响应
- **THEN** 严格保留内容和工作树的二次校验，真实程序与模拟模型的证据分别记录。
