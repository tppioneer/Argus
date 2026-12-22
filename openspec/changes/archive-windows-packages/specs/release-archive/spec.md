## ADDED Requirements

### Requirement: 保留历史交付并精简 main
Argus SHALL 保留清理前的完整提交和原有标签，将历史文件归档到 release-archive，后续 main 仅引用安装包。

#### Scenario: 查阅历史安装包
- **WHEN** 用户从产品文档查看旧包、校验文件或截图指南
- **THEN** 链接指向对应版本的归档文件，普通 main 检出不含 releases 目录

#### Scenario: Windows 安装升级
- **WHEN** CI 从更新后的 main 运行安装升级验证
- **THEN** 两份旧版样本按固定提交和摘要取回，完成升级、恢复与卸载演练，本次仓库维护不发布客户端
