# GIT-02 · 快捷提交与逐分支交付

Windows x64 0.6.0.54 · [OpenSpec](../openspec/changes/git-delivery/design.md) · [交互依据](64-viewshot-v2-review.md)

UI-06、UI-12、UI-22 至 UI-24 约定普通会话与 Bot 共用分支核对、授权、指令及 Git 回执。用户未指定目标时不自动推送。

## 界面

悬浮球支持配置推送或企业 MR、可选同步、预览提示词、仅保存和复用。Ctrl 加左键重配。Bot 列表默认不选且只提交，按所选分支二次核对，不扩选或自动提级。

## 服务和数据

宿主核对会话归属、原始分支、HEAD、远端和已验证文件内容。当前执行者通过本轮回复生成说明，宿主按授权执行 Git 并保存每步回执。提交前可 fetch 和 rebase，禁止强推及自动合并。已提交未推送可按原提交继续。未知远端状态先核对。

## 验收路径

使用临时本地仓库和 bare origin 验证消息、归属、同步、提交、推送及后续分步回执，Windows 检查配置和交接入口。只纳入当前已确认改动。未选分支保持原状态。新任务无原批次许可，MR 仅在得到实际标识后记为待人工合并。

## 交付过程

- 快捷设置保存在真实会话中，普通单击复用同一分支与远端的配置。工作区仅显示文件数量。额度不足、没有可纳入的已验证改动或未连接时不发送。Agent 接收专用提示词，输入草稿不参与。当前结构化修改与 Git 执行链由 Codex 会话承载，OpenCode 仅提供只读文本接手。
- 宿主只纳入已验证、文件内容和原始基线可核对的变更。使用路径限定的 git commit --only，不按提示词解析执行命令。选择同步时先 fetch 目标再 rebase --autostash，冲突停止。工作区有其他改动时不做自动同步。
- Bot 新任务单独授权。原计划已授权 MR、远端身份一致且完成该项验证后才能自动派发。手动选择从空清单、仅提交开始，确认按分支分别下发。结果写入来源会话，提交和推送分别持久化。已推送用远端分支核对哈希。未知结果或重启中断不再次发起。
- 企业工具目前约定为 git mr 加一个合入分支位置参数，推送同名源分支后调用。仅识别工具实际输出的链接或 !编号，不自动合并。未提供企业环境，命令行参数和回执格式仍须在企业环境核对。
- 主流程在隔离目录用 Codex CLI 和本机响应服务完成审批、修复、运行 node --test、重启恢复及提交说明生成。实际 git init --bare 创建本机 origin，再 fetch、rebase、commit、push 和 ls-remote 核对。未向业务远端发起 MR。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 6f1dc51dbcbe6d02e0bb070fe91d6b9e75cb5c7d4f6152f7b411693828c09fcd。

## Windows 交付

[构建 a8ea45d](https://github.com/tppioneer/Argus/actions/runs/50838325102) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.54/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.54/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[git-preview](evidence/git-02/codex-git-preview.png)。模型响应由本地测试服务提供。
