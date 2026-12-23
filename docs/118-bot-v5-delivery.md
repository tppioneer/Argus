# 我的 Bot V5 实施与验证

[验收矩阵](117-bot-v5-review.md) · [OpenSpec](../openspec/changes/refactor-bot-conversations/tasks.md) · [架构](63-my-bot-architecture.md#bot-v5)

按版本核查 GitHub Releases。每个体验版的 Windows.png 来自当次 WebView2 主流程，Comparison.png 左为 V5，右为 Windows。原型仅存核对用图，不加入构建。截图中的仓库、模型响应及企业 MR 使用测试数据。外部服务、实机和用户确认另计。版本记录与发布结果分开，只有附件可下载才代表已发布。

## BV5-01 · [0.6.0.113](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.113) · 01、25

在创建 Bot 中展开高级选项，查看固定规则并返回原草稿。主控、子 Agent 分开保存补充提示。Windows 旅程保留 bot-create、bot-permissions、bot-role 三帧。

- Go 的私有规划入口绑定 Planner，限制到支持结构化只读的 Codex。独立临时空目录、短期线程，禁用命令、搜索、扩展和多代理，沿用线程回读、只读沙箱与 MCP 清单核对。普通调度拒绝操作规划会话。旧 AskBot 仅返回当前 Bot 的项目记录文本，不再启动工程会话。
- Linux 主流程用官方 Codex 0.179.0 与本地 Responses 服务完成两次规划、独立派发、核对和重开。隔离依赖可信 CLI 的协议实现，不等于隔离恶意的本机可执行文件。
