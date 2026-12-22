# 本机工作台 · GitHub #13 与 #12

[OpenSpec](../openspec/changes/restore-workbench-actions/design.md) · [接口](05-contract.md)

## FIX-13 · 0.6.0.94
按 08 新建项目的弹窗、六个图标和按钮布局，按 #13 改为路径必填。名称与目录独立。选择器返回后允许继续编辑，取消或关闭表单仅丢弃草稿。系统选定目录前禁用创建。沿用 SQLite v10，首次显示与重启均从项目表及展示表取数。

- Go 主流程 TestCreateNamedProject 用临时本地目录验证选择后未创建、确认后保存、重新打开保留三项数据。
- Windows live-journey 在本机工作台从加号进入、填写名称、选图标并拍摄表单。原生目录选择器需人工体验，自动化不操作系统文件对话框。
- [体验版及截图对照](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.94)

本地记录：OpenSpec 严格校验、前端 32 项主流程、13 事件契约、39 份静态参考、Go 主流程与 go vet 通过。Windows 构建与截图按对应提交的 Actions 记录核验。
