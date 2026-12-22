# AG-07 · Antigravity 独立登录与原会话交互

> 本文记录 AG-07。当前登录与配置流程以 [AG-24](113-agent-setup.md) 为准。

Windows x64 0.6.0.67 · [OpenSpec](../openspec/changes/antigravity-acp/design.md) · [交互依据](64-viewshot-v2-review.md)

桌面进程不能代表 agy CLI 登录与权限。原生自动允许的命令不能只依靠前端拦截。

## 界面

按指定路径、PATH 和常用安装目录识别 agy。显示专用登录命令和账号可见模型。只有明确引导才投递当前轮，普通发送仍排队。单次只读许可与业务表单在待处理答复。

## 服务和数据

使用独立 app-data-dir、无默认自定义项和终端沙箱，禁用写入、命令、联网工具和 MCP。只允许工作目录内已核准的单次读取。按会话与执行编号绑定请求，记账后才回原管道。

## 验收路径

通过官方 agy 完成握手和身份诊断，用独立协议样例核对表单、单次答复、引导和停止。未登录、无模型或权限配置无法核对时仅保留诊断及历史。官方账号实机单独列出。

## 操作与证据

在设置展开 Antigravity，点击「准备专用配置」。宿主只新建 ~/.gemini/argus-acp/settings.json，权限定义与预期不同时不覆盖。复制终端命令 agy acp --app-data-dir argus-acp --login 进行官方登录，再点重新检测。已准备的配置会创建空白 CLI 会话以核对账号当前可见模型，不发送用户消息。CLI 附件在当轮独立目录内暂存，关闭时清理。仅支持一次读取该副本，写入、命令和 MCP 均禁止。提问只接受当前 sessionId 下的字符串或单选表单，许可不进入交接摘要。

Linux 官方 1.6.1 的 --version、acp --help、独立数据目录、ACP v1 握手和要求登录的结果均已核对。TestAgyFlow 在测试进程验证表单、文件单次许可和显式引导。取消、消息队列与续接共用 AG-05 通道。未使用 Google 账号，未验证该厂商的线上回复、Windows 终端沙箱和真实 Bot 执行。官方 [ACP 文档](https://antigravity.google/docs/ide/extensions/acp/) 与[权限规则](https://antigravity.google/docs/cli/permissions/)。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 aa5dee2ac662db6507d9a8d71990b8403858e17e7bf63260fc17c616477157fa。

## Windows 交付

[构建 6188d7b](https://github.com/tppioneer/Argus/actions/runs/50854624701) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.67/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.67/Argus-Setup-Windows-x64.zip.sha256)

此构建保留作历史记录。单一安装的交接摘要在 0.6.0.69 恢复，建议使用 [0.6.0.71](21-windows-release.md)。
