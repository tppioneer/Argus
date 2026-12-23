# 我的 Bot V5 实施与验证

[验收矩阵](117-bot-v5-review.md) · [OpenSpec](../openspec/changes/refactor-bot-conversations/tasks.md) · [架构](63-my-bot-architecture.md#bot-v5)

按版本核查 GitHub Releases。每个体验版的 Windows.png 来自当次 WebView2 主流程，Comparison.png 左为 V5，右为 Windows。原型仅存核对用图，不加入构建。截图中的仓库、模型响应及企业 MR 使用测试数据。外部服务、实机和用户确认另计。版本记录与发布结果分开，只有附件可下载才代表已发布。

## BV5-01 · [0.6.0.113](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.113) · 01、25

在创建 Bot 中展开高级选项，查看固定规则并返回原草稿。主控、子 Agent 分开保存补充提示。Windows 旅程保留 bot-create、bot-permissions、bot-role 三帧。

- Go 的私有规划入口绑定 Planner，限制到支持结构化只读的 Codex。独立临时空目录、短期线程，禁用命令、搜索、扩展和多代理，沿用线程回读、只读沙箱与 MCP 清单核对。普通调度拒绝操作规划会话。旧 AskBot 仅返回当前 Bot 的项目记录文本，不再启动工程会话。
- Linux 主流程用官方 Codex 0.179.0 与本地 Responses 服务完成两次规划、独立派发、核对和重开。隔离依赖可信 CLI 的协议实现，不等于隔离恶意的本机可执行文件。

## BV5-02 · [0.6.0.114](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.114) · 02、13、24

- codex.db v12 通过迁移快照保留原库。bot_conversations、bot_links、bot_messages 分别存放对话、批次归属、消息。历史批次按原 ID 建立唯一归属，不补写虚构消息。新计划随首版事务写入来源消息。SaveBotDraft 按版本保存文本，附件保留在当前窗口。
- OpenBotConversation 新建空对话。BotConversations 按 Bot 查询历史和来源引用，配合 BotBatches 在抽屉定位项目任务。点示例只追加草稿。并发设置和空间回收移至更多操作。主流程核对草稿落库、重开和旧库快照恢复。跨对话答复在 BV5-05 接入。

### 联调修正

初次 01 验收在“打开来源会话”处停止。误将来源跳转交给问答展示回调，已恢复按项目与独立会话 ID 导航。首轮不发布，修正版保留已进入 main 的 v12 迁移和对话外壳，分别复验 01、02，仍以各自构建的原生截图为准。
02 复验增加历史抽屉截图，核对关闭面板后仍在当前对话。

## BV5-03 · [0.6.0.115](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.115) · 03–05、07

- PostBotMessage 是主输入框的统一入口。Go 先分辨明确的指令，材料讨论用隔离主控生成结构化 Answer，不创建批次。询问进度查询本地事实。分工可取上次用户主动提供的编号材料，计划复用逐行覆盖与依赖检查。普通语言未明确授权的内容保留讨论或澄清，当前分类以中文指令规则为主。
- 主窗口用时间线与建议分工卡替代阶段导航。调整分工可逐项暂缓，默认仅分析。旧版授权面板保留在“核对授权”，取消时不会启动。单项明确只读委派走独立批次。实际桌面测试沿用六来源四项再修正五项的旧轨迹，V5 三项子集单列验收。
