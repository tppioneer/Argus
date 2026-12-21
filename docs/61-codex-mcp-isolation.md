# R03 · 在已配置 MCP 的机器上使用只读对话

适用于 Argus Windows x64 0.6.0.36。[OpenSpec 设计](../openspec/changes/isolate-codex-mcp/design.md) · [验收条件](../openspec/changes/isolate-codex-mcp/specs/agent-capabilities/spec.md)

## 升级与重试

保留本机 Codex、登录状态和 MCP 配置。退出旧版 Argus，安装新版或将便携包完整解压到单独目录。打开「使用 Codex」。旧版如果提示「只读对话需要无 MCP 的 Codex 配置」，当次首条消息尚未投递给模型。复制旧记录中标为「未发送」的文本，新建会话后手动发送一次。已有原生线程的会话可使用「恢复连接」。升级和恢复均不会自动补发消息。

## 原因与修复

0.6.0.35 通过空表尝试清除当前进程的 MCP 配置。Codex 合并配置时仍可保留已有条目，状态清单也包括已禁用的注册。旧版遇到任何条目就停止连接。

- [进程](../internal/live/transport.go)继续复用原本机账号、模型和历史目录，只在 Argus 的独立进程中关闭插件等入口。
- [协议](../internal/live/protocol.go)在建线程和恢复前以当前目录读取有效配置。只提取服务名，通过线程 config 将各服务的 enabled 设为 false。不会向 UI 或数据库复制服务地址、参数和凭据，也不改写配置文件。
- 建立线程后按页核对服务。清单为空，或全部条目明确为 disabled 且无可用工具，才允许继续。未能确认隔离时仍停止，消息保持未发送。重连前会重新探测。只读沙箱、网络限制和审批策略保持不变。
- 不对其他 Codex 客户端禁用 MCP。该版本的真实会话仍只支持文本，不能调用 MCP 工具。

## 验证范围

[Go 主流程](../internal/live/live_test.go)在临时 Codex 目录中配置一个启用和一个已禁用的本地服务，核对独立会话、流式回复、引导、排队、重开续聊和停止。另用 [Windows WebView2](../frontend/scripts/live-journey.mjs) 演练带已启用服务的首发和重启恢复。两者均核对 MCP 请求数为零，配置文件内容逐字节相同。模型由本地固定回复服务提供，不涉及在线账号、外部 MCP 或用户机器上的具体扩展。

Linux 上 0.172.0-alpha.2、0.172.0、0.179.0 均已通过上述 Go 主流程与竞态检查，MCP 请求数为零，配置内容未变。前端 32 项主流程、13 项契约事件、39 份冻结参考核对通过。

## Windows 验收

[0.172.0](https://github.com/tppioneer/Argus/actions/runs/50795510133/job/156756255490) 与 [0.179.0](https://github.com/tppioneer/Argus/actions/runs/50795510133/job/156756269944) 的 Go、Wails 和 WebView2 主流程均已通过。两版均记录零次 MCP 请求，临时配置内容未变。重开并恢复前后模型请求数保持 3 次，手动续聊后为 4 次。以下是 0.179.0 的真实界面与本地测试回复。[Windows 安装包与校验值](21-windows-release.md)

| 新建会话 | 重启续聊 |
| --- | --- |
| ![只读会话](evidence/r03-windows/codex-start.png) | ![恢复续聊](evidence/r03-windows/codex-resume.png) |
