# AG-04 · 按本机安装和连接能力交接会话

Windows x64 0.6.0.64 · [OpenSpec](../openspec/changes/agent-programs/design.md) · [交互依据](64-viewshot-v2-review.md)

两个固定执行者的切换无法表达桌面、CLI、协议、账号与实际可用动作的区别。

## 界面

在 Agent 与模型分列本机入口和诊断。悬浮球按项目列出可接手程序，核对摘要后新建会话，保留原审批、队列和草稿。

## 服务和数据

独立进程用 stdin/stdout 交换 ACP v1 帧，一次只处理一个请求循环，关联通知和反向请求。目录与程序由宿主发现或本机选择，路径绑定程序名。旧会话沿用原传输。

## 验收路径

通过独立协议进程协商、接收语义更新、取消和关闭，再核对同项目交接。只把确认过的摘要交给指定目标。握手不证明登录、模型回复或可读写项目。

## 入口核对
- Antigravity 官方 Windows 安装脚本在 LOCALAPPDATA 下的 agy/bin 放置 agy.exe。Linux 官方 1.6.1 经 SHA-512 校验，在临时 HOME 返回 ACP v1，session/new 返回需认证。无 Apple、Google 或 IDE 登录状态迁移。
- ZCode 4.0.0 的 GitHub Releases 提供桌面安装包。独立 CLI 见 [官方构建说明](https://github.com/zai-org/ZCode/tree/82a618d43999f50b22115cfba5d602ec2c6b9e8b/apps/zcode-cli)，只认独立入口。非 ACP 通道留给 AG-08。
- OpenCode 1.19.6 和 @deepseek-ai/dsh 0.3.0-rc.4 已在空目录返回 ACP v1 和新会话。DSH 的 agentInfo 版本 0.0.1 属于协议实现，不能代替 CLI 版本。三者均未对外发模型请求。
- TestACPConversation 使用独立测试进程完成初始化、更新、取消确认与回收。TestOpenCodeSession 使用官方 CLI 和本机响应服务核对同项目关联与原始摘要。模型授权范围分期开放。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 bedb4e1172c1fb1f5fcd7632e7ce970966c9dbee21751cb74d18c6ac054e78de。

## Windows 交付

[构建 43559ea](https://github.com/tppioneer/Argus/actions/runs/50852277291) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.64/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.64/Argus-Setup-Windows-x64.zip.sha256)

此构建保留作历史记录。单一安装的交接摘要在 0.6.0.69 恢复，建议使用 [0.6.0.71](21-windows-release.md)。
