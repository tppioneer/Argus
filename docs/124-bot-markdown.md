# BV5-17 · Bot 对话 Markdown

[OpenSpec](../openspec/changes/render-bot-markdown/design.md) · [前端设计](04-frontend.md) · [Windows 0.6.0.133](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.133)

## 阅读和复制

打开「我的 Bot」，在对话中让主控比较两张问题单。模拟工作区可在 V5 场景「03 讨论材料」查看示例。

- 主控回复在原位置逐步排版，正在回复的标记放在名称旁。定稿后可在右上角复制完整 Markdown，代码块另有复制按钮。未变化的正文复用渲染结果。历史对话重新打开时按相同规则显示。
- 标题、段落、重点、编号、引用、行内代码和表格使用主题色。代码块沿用查看器的基础语法高亮。表格和代码可以各自横向滚动，不改变阅读栏宽度。图表等到回复结束再生成。
- 每条执行回执保留子会话入口。主控总结按类型和正文分栏，每条下方直接给出相应来源。窄栏中类型移到正文上方。任务名称、用户输入和业务操作保持独立。
- Bot 讨论没有普通会话的文件访问身份，因此链接只提供地址复制。保留受限内嵌图片和隔离的图表渲染，跳过原始 HTML，不自动请求远程图片。SQLite、回执判定、权限和派发流程保持不变。

## 验收

Chromium 以真实组件和模拟数据检查明暗主题、流式到定稿、正文与代码分别复制、总结跳转和窄窗口。440 px 视口内的宽表与代码在各自区域滚动，外层对话没有横向滚动。

Windows 流程在 Wails 与 WebView2 内使用真实 Codex CLI 和受控回环响应。核对流式标题与加粗、定稿只展示一次、两行表格和两条编号、引用和代码操作、Windows 剪贴板原文，以及五选三汇总的 Markdown 和三个来源。整窗加载普通会话样式后，检查首条判断的文字与类型标签对齐，来源紧跟正文。无需登录在线模型。

[流式](https://github.com/tppioneer/Argus/releases/download/v0.6.0.133/bot-stream.png) · [对话](https://github.com/tppioneer/Argus/releases/download/v0.6.0.133/Windows.png) · [代码](https://github.com/tppioneer/Argus/releases/download/v0.6.0.133/bot-markdown-code.png) · [主控总结](https://github.com/tppioneer/Argus/releases/download/v0.6.0.133/bot-selected-text.png)
