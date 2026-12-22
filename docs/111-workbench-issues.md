# 本机工作台 · GitHub #13 与 #12

[OpenSpec](../openspec/changes/restore-workbench-actions/design.md) · [接口](05-contract.md)

## FIX-13 · 0.6.0.94
按 08 新建项目的弹窗、六个图标和按钮布局，按 #13 改为路径必填。名称与目录独立。选择器返回后允许继续编辑，取消或关闭表单仅丢弃草稿。系统选定目录前禁用创建。沿用 SQLite v10，首次显示与重启均从项目表及展示表取数。

- Go 主流程 TestCreateNamedProject 用临时本地目录验证选择后未创建、确认后保存、重新打开保留三项数据。
- Windows live-journey 在本机工作台从加号进入、填写名称、选图标并拍摄表单。原生目录选择器需人工体验，自动化不操作系统文件对话框。
- [体验版及截图对照](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.94)

本地记录：OpenSpec 严格校验、前端 32 项主流程、13 事件契约、39 份静态参考、Go 主流程与 go vet 通过。Windows 构建与截图按对应提交的 Actions 记录核验。

## FIX-12 · 0.6.0.95
- 新建会话仅保留单个 Agent。左下角「＋」直接选择文件。拖入和粘贴追加到对应草稿，普通粘贴沿用系统行为。点击附件看预览，叉号只移除本项。点击发送、排队或引导时读取仍保留的内容。支持 UTF-8 文本与 PNG、JPEG、WebP、GIF。无图片能力时不发送残缺消息。原受控修改移至下方「本轮权限 → 提出修改方案」，仍须核对写入和测试。
- 悬停省略号和右键均使用该行 ID，保留标题菜单和确认。侧栏不列归档或计数。进入「归档与回收 → 已归档」搜索、查看或恢复。
- 本地通过 OpenSpec、32 项前端主流程、13 事件回放、39 份静态参考、Go 主流程和静态检查。真实 Codex CLI 0.172.0 和 0.179.0 配合回环 Responses，确认一轮收到文件正文和图片。临时 Chromium 组件环境用模拟宿主验证同名会话取消、归档与恢复。
- Windows live-journey 使用 WebView2 选择文件，注入拖放和粘贴事件，检查送达内容，再对真实 SQLite 会话按 ID 归档及恢复。CI 图稿分别对照 09 及 10。系统剪贴板截图、资源管理器实际拖入及在线模型识图效果仍需现场体验。
- [体验版及两组截图](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.95)
