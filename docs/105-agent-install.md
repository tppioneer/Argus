# AG-11 · 五款 Agent 安装引导

Windows 0.6.0.77 · [OpenSpec](../openspec/changes/unify-agent-install/design.md) · [发布规范](104-github-releases.md)

「接入本机 Agent → 安装指引」按产品列出五份帮助。「设置 → Agent 与模型」的本机程序卡片保留检测状态、安装位置和已有配置。展开相应程序即可复制提示词、查看官方文档或复制单条终端命令。安装完成后回到对应卡片重新检测。首次接入页的模拟连接不代表实际安装成功。

| 产品 | 安装与复核重点 |
| --- | --- |
| Codex | 复用可用的 app-server，缺少 CLI 时执行 npm install -g @openai/codex。先查登录状态，不重复授权 |
| OpenCode | run 和 ACP 使用同一 CLI，检查原生可执行文件与 --pure，复用已有 provider/model |
| DeepSeek Harness | 核对 npm 入口、acp profile 和已验证的插件布局。只检查 DEEPSEEK_API_KEY 是否存在 |
| Antigravity | 识别 agy.exe，先在 Argus 准备专用配置，再使用专用登录命令 |
| ZCode | [桌面版优先](137-zcode-desktop.md)，可指定 ZCode.exe，保留独立包 bin/zcode.mjs |

复制后可将完整文本交给可信的本机助手。Argus 不执行剪贴板内容。登录命令只供明确未登录时使用。若用户已安装其他版本，先检查能力，不自动替换、降级或覆盖原配置。提示词不包含本机凭据。文档按钮只接受预置的产品 ID，交给系统默认浏览器或用户已选的 Chrome。

本工单不更改旧线程、模型分配、授权、工具权限或数据库。运行时以检测结果为准。OpenCode 和 DSH 的兼容安装样例沿用 Windows 适配器联验环境。测试中的两版 Codex 仅是回归样本。

## 验证与交付

- 前端 32 项主流程，13 个契约事件，39 份设计参考。Go 主流程、vet 和 Windows x64 交叉打包通过。两个本地 ZIP 已核验摘要。
- 本地 Chromium 使用真实组件和模拟宿主，逐字核对首次接入的五份文本以及设置的六个通道，检查命令和文档 ID。五个官方地址可访问。未调用安装命令、操作用户凭据或执行外部登录。
- [Windows CI](https://github.com/tppioneer/Argus/actions/workflows/contracts.yml) 的两版 Codex 作业使用真实 WebView2 和系统剪贴板。截图名为 codex-agent-guides.png。执行日志分别记录五份完整提示词和六个设置入口。文档外部浏览器唤起与厂商登录仍需用户环境确认。
- [体验版 v0.6.0.77](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.77) 由同一提交触发，附件以该页 SHA256SUMS.txt 为准。
