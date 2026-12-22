# ISSUE-10 · 任务详情与来源阅读一致

Windows x64 0.6.0.73 · [OpenSpec](../openspec/changes/task-markdown/design.md) · [交互依据](64-viewshot-v2-review.md)

#10 的多单长回答需要先看每张单的验收点，再按来源会话的结构阅读，不应由摘要截断或压平内容。

## 界面

在正文前保留打开来源会话入口，按来源编号并列出验收点。回答与原会话共用 Markdown 组件，标题、列表、段落、代码和局部横滚表格均可读。

## 服务和数据

通过任务的执行标识定位那一轮已完成消息。历史摘要作为缺少正文时的回退。表格滚动限制在自身区域，普通回答保留文本选择。

## 验收路径

在 Windows 展开合并第 1、6 单的任务，核对来源与验收点并进入原会话。两处的富文本结构及内容一致，宽表不改变聊天窗口宽度

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 a04cb865d4f1000541767dac2ea71277b90dd000b5dcca135173aa8abff3b16c。

## Windows 交付

[构建 58a0c49](https://github.com/tppioneer/Argus/actions/runs/50866169744) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.73/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.73/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[task-rich](evidence/issue-10/codex-task-rich.png) · [dispatch](evidence/issue-10/codex-dispatch.png)。模型响应由本地测试服务提供。

Windows 任务详情及来源会话显示同一份本地回答。界面检查对照完整回答的 DOM，并检查标题、段落、编号步骤、表格、代码和两个验收点。
