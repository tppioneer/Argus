# LIVE-06 · 真实提问与待处理

Windows 0.6.0.39 · [OpenSpec](../openspec/changes/live-decisions/design.md) · [UI-02](64-viewshot-v2-review.md#逐项验收)

## 如何体验

进入真实工作台，选择项目，确认设置中「交互式提问」可用。发送「请使用 request_user_input 询问我要采用邮箱验证还是短信验证，等我选择后再给出结论」。具体模型决定是否发出原生提问。普通文本问句不变成审批。

新问题出现在输入框上方。推荐只标注，手选或填入有效的其他答案后才能确认。收起保留输入。待处理可查看多个会话，稍后处理或按 Esc 回到原位置。原生请求消费后，正文展示答复与状态。通过「重新选择」查看原值，要更正时请在原对话发起新问题。旧请求不会重复回送。等待答复的轮次可停止，其余会话继续。

## 技术范围

对照 viewshot-v2 abe1d6d 的 20、21、22，并按二次复核修正首次预选。只读 Codex 采用原生计划模式允许必要的澄清。协议声明缺失则继续原有只读文本路径。沙箱、MCP 和执行环境限制保持不变。此版本未开放文件修改或命令授权。

宿主按连接保存 JSON-RPC 请求标识，支持数字零。绑定项目、会话、执行、轮次、问题、版本和范围摘要。新决定保存后等待用户，提交时在原有命令幂等事务中保存答复，再发给原连接。原生 serverRequest/resolved 对应的已提交回答记为送达，提前结束或断开时未确认的答案保留待核对标记。重启不复答。普通草稿与请求输入分开保存在窗口中。

## UI-02 实测

[f3d3749](https://github.com/tppioneer/Argus/commit/f3d37490920bc680b16dc50a6e06eaeae0d9926e) 的 [0.172.0](https://github.com/tppioneer/Argus/actions/runs/50816230038/job/156826813040) 与 [0.179.0](https://github.com/tppioneer/Argus/actions/runs/50816230038/job/156826812970) 分别用 Windows 官方 CLI、WebView2 和本地 Responses 服务核对问答。[安装升级](https://github.com/tppioneer/Argus/actions/runs/50816230038/job/156826812425)与[安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.39/Argus-Setup-Windows-x64.zip)。本地已通过前端 32 项、契约回放 13 个事件、Go 主流程和 OpenSpec。没有使用用户付费账号。

| 步骤 | 1024 × 720 浅色 Windows 客户端 |
| --- | --- |
| 首次打开推荐项未选中，确认不可用，输入区仍可写 | [固定问题区](evidence/live06/codex-question.png) |
| 选中后收起重开，经待处理核对同一选项 | [待处理](evidence/live06/codex-inbox.png) |
| 确认后正文一条回执，原草稿、焦点和选区恢复 | [答复](evidence/live06/codex-answer.png) |
| 重启并主动恢复，模型请求计数仍为 6，未重复回送 | [再次打开](evidence/live06/codex-decision-reopen.png) |
