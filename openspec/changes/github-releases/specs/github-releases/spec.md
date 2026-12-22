## ADDED Requirements

### Requirement: Windows 工单体验版
Argus SHALL 将已验收的 Windows 工单交付到 GitHub Releases，保留源码与交付记录的关联，正式版须经产品负责人另行确认。

#### Scenario: 首个体验版
- **WHEN** 将已验收的 GA-02 发布为 v0.6.0.76
- **THEN** 用户可从体验版下载原安装程序、便携包、现场验收包与校验清单，标签对应原构建提交

#### Scenario: 新工单交付
- **WHEN** main 提交新的工单版本且 Windows 检查全部通过
- **THEN** CI 自动发布同次验收的三个文件和校验清单，关联源码与验收记录，不将新包提交到 Git
