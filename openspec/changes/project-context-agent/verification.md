# PA-12 · Windows 0.6.0.226 验收记录

## 设置和使用

1. 旧项目进入助手时先显示[待确认提示](../../../docs/evidence/PA-12/01-upgrade.png)。在[项目设置](../../../docs/evidence/PA-12/02-settings.png)核对 Agent、模型、模式和可发送的材料，点击「确认只读访问」再保存。首次启用及更换接收方使用同一确认步骤。关闭助手可以停止后续分析。
2. 在助手输入框发问，例如「为什么 SelectInstallation 保留原来的安装？」。[示例回答](../../../docs/evidence/PA-12/04-answer.png)区分事实、推断和建议。点击文件引用查看对应行，[读取记录](../../../docs/evidence/PA-12/06-reads.png)列出调用种类及来源。
3. 主动模式还会在普通会话有新的完成回执时进行分析。原线程的追加、引导及排队依旧要求用户确认。未增加共享工作区冲突归属推断。

## 已执行的本地主流程

- OpenSpec project-context-agent 严格校验。前端 npm ci、npm run verify 通过，包括计划、37 个测试、13 个连续事件契约回放。Go 全仓主流程、Windows amd64 交叉构建和发布说明生成通过。
- 另用官方 Codex CLI 0.179.0 运行 9 个项目助手主流程。TestProjectAssistantContext 在没有任何会话的临时项目上使用 list_files、search_code、read_file、git_history，核对搜索、跨行内容和提交来源。TestProjectAssistantConversationTools 通过 list_sessions、list_active_tasks、search_sessions、get_session_context、read_session 获取普通会话、追溯原线程。既有确认、主动分析、独立工作树协调及来源固定流程通过。
- 截图使用构建后的前端、Linux Chromium、测试桥接与真实 Go 服务，示例 Git 仓库与 SQLite 配置。模型端采用本地 Responses 回环，脚本指定读工具顺序和最终回答，Codex App Server 真实发现并调用 MCP。设置演示从无 ContextVersion 的已有配置开始。以上验证传输及交互，未评估商业模型的自主选工具质量。
- OpenCode ACP、DSH、Antigravity、ZCode 走已有隔离适配器。本工单未逐一用这四款 Agent 及外部账号实测新问答流程。Windows 安装、升级、桌面回归和自动发布见 [Actions](https://github.com/tppioneer/Argus/actions) 和[版本页](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.226)。
