# 设计与接口

1. 在现有 Codex 适配器中检查 config/read、线程 config 覆盖和清单分页能力。关闭独立进程的插件与应用扩展，避免自动注入。继续使用原 CODEX_HOME 和可执行程序。
2. 新建与续聊均在账号和原线程核对后、启动或恢复线程前，以目标 cwd 请求 config/read，不返回分层详情。宿主仅提取 mcp_servers 的键，在内存构造嵌套表，逐个设置 enabled 为 false。随 thread/start 或 thread/resume 的 config 一次性提交。使用原始键，避免把名称解释为配置路径。不向界面、日志、SQLite 传递原配置、端点或凭据。
3. 按 threadId 分页读取 mcpServerStatus/list。仅清单为空或所有条目均明确 disabled 且没有暴露工具时允许继续。无法确认、仍有可用服务或分页未完成时，不投递用户输入。保留未发送状态，说明原因，不让用户删除本机配置。恢复时核实原线程历史，保持手动续聊。
4. 前端只读说明明确作用域，无新增设置或开关。复用当前消息状态与提示。无需修改 Wails 对外类型或表结构。

参考 [Codex 官方运行时状态用例](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/app-server/tests/suite/v2/mcp_server_status.rs) 和本机官方平台包。验收使用独立的临时配置、真实 App Server 与回环模型，分别检查对话主流程、MCP 请求数和配置原文。无在线账号依赖。
