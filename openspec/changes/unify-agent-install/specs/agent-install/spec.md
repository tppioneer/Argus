## ADDED Requirements

### Requirement: 按产品提供安装引导
Argus SHALL 为 Codex、OpenCode、DeepSeek Harness、Antigravity 和 ZCode 提供独立安装提示词和官方文档，复制只写剪贴板。

#### Scenario: 首次选择安装帮助
- **WHEN** 用户在接入页打开安装指引并复制某款产品的提示词
- **THEN** 页面短暂显示复制结果，剪贴板包含所选产品的完整 Windows 步骤，连接状态不变

#### Scenario: 从设置复核安装
- **WHEN** 用户在本机程序卡片复制安装提示词、查看文档并重新检测
- **THEN** 文档使用已配置的外部浏览器，检测仍按原程序通道执行，OpenCode 两个通道共用安装引导

### Requirement: 复用本机 Codex
Argus SHALL 保留可用的 Codex CLI 及桌面登录，不以特定版本作为安装目标或接入条件。

#### Scenario: 用户已有可用的 CLI
- **WHEN** 用户取得 Codex 提示词
- **THEN** 提示词要求先检测命令能力并执行 codex login status，仅在缺少 CLI 时提供无版本号的安装命令，仅在明确未登录时引导授权
