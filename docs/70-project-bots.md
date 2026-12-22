# BOT-01 · 项目绑定与首页示例

Windows x64 0.6.0.43 · [OpenSpec](../openspec/changes/project-bots/design.md) · [交互依据](64-viewshot-v2-review.md)

用户已确认 MOCK-UI。真实工作区需要独立于历史模拟批次的项目 Bot，遵循 UI-05。

## 界面

从我的 Bot 创建和切换，选定唯一项目与宿主，分别编辑主控、子执行者的提示和工具引用。示例可新增、编辑、隐藏和排序，点击只另起一行填入当前草稿。

## 服务和数据

真实库 v6 使用 project_bots 按 ID、版本和绑定项目保存配置，宿主复核本机 Agent 路径和目录身份。角色的外部 MCP 引用默认空，仅保存配置意向，不能改变只读进程权限。每个 Bot 单独保存窗口草稿。

## 验收路径

创建本机 Codex 项目助手，调整示例并重新打开。绑定不随子 Agent 变化，取消编辑不覆盖原卡片，点示例不调用模型。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 63e8e474d65c8640c6503db3759fcb451d1c3a8b3cf9e79376efdf7df9c2c7a5。

## Windows 交付

[构建 89cf219](https://github.com/tppioneer/Argus/actions/runs/50832007274) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.43/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.43/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[bot-role](evidence/bot-01/codex-bot-role.png) · [bot-home](evidence/bot-01/codex-bot-home.png)。模型响应由本地测试服务提供。
