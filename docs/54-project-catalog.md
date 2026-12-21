# Q31 · 项目管理与跨项目搜索

## 设计

对照冻结 [07、08、11](https://github.com/tppioneer/Argus/tree/design-v0.0.1/design/specs)。项目栏标题行提供管理和添加两个入口。管理窗口显示每个项目的图标、名称、完整路径、项目会话数和历史会话数。归档不计入两类统计。点项目进入原项目页，铅笔修改名称和图标。为避免误删本地历史，最后一项改为从侧栏隐藏或重新显示。管理列表始终包含隐藏的项目。当前项目、有待处理的项目保持可见，切换后再按偏好显示。打开目录会重新显示该项目。不会修改任何磁盘目录或改变任务状态。

新建表单提供六个图标、必填名称和可选的 Windows 项目路径。路径只作 Mock 标识，省略时沿用自动分配。模拟目录唯一，名称可以相同。编辑时路径只读，保留 ID、分支、会话关联和原工作树。

搜索沿用工作台入口。在内存中对已载入的项目名、路径、会话名、执行者、分支、对话文字、报告路径与正文做不分大小写的子串匹配。每条会话最多出现一次。项目会话在前，历史及归档各自分组并显示数量。显示项目、执行者和同名项目的目录，正文命中显示摘录。当前记录回到原会话，历史先预览，归档只读。目标以 ID 关联，不因名称相同而更改。取消不更改位置或草稿。

## 实现与验证

沿用 ArgusPort、Go SQLite v3 的 mock_projects JSON 和既有保存机制。新增可选的 icon、hidden，不改旧记录。搜索不写入数据库。项目管理是独立对话框，原目录选择器仍在加号下。验证创建、编辑、按侧栏偏好显示、跨项目查找及重新打开后读取原项目，分别记录开发预览和 Windows 截图。会话整理的 10 号菜单另行核对。

## 本地记录

0.6.0.30 的 31 项前端主流程、13 个契约事件回放、Go 主流程、go vet、39 份冻结参考核对及 Windows x64 便携包检查通过。搜索同项目同 Agent 的同名记录时额外显示会话 ID。项目页有历史记录时直接提供历史标签，避免仅有 Codex 导入记录时缺少入口。

Chromium 使用独立开发存储，核对新建 Slate Desktop、选图标和模拟路径、改名、隐藏和恢复、搜索「登录」及「建议保存登录之前」。核对回到 Orbit Web 的原待处理会话，内容不变。1000 × 600 重开后用完整工作区快照核对保存结果。

[新建项目](evidence/q31-browser/catalog-new.png) · [管理项目](evidence/q31-browser/catalog-projects.png) · [分组搜索](evidence/q31-browser/catalog-search.png) · [正文摘录](evidence/q31-browser/catalog-text.png) · [小窗口重开](evidence/q31-browser/catalog-reopened.png)

## Windows 验收与原型对照

[4c88f2f 的 Windows 回归](https://github.com/tppioneer/Argus/actions/runs/50744683638)通过。生产安装包完成安装、覆盖升级和重开。[下载与校验值](21-windows-release.md)。Windows Wails 验收宿主用临时用户目录、真实 SQLite 与 WebView2 重复上述项目主流程，核对原会话及恢复快照。[完整截图归档](https://github.com/tppioneer/Argus/actions/runs/50744683638/artifacts/17415130007)共 233 张 PNG，ZIP 的 SHA-256 为 `d8d15e3f635879dbccd70976d74fb6ac8a1be320622c217d24a1011b01160fba`。

| 冻结原型 | Windows 客户区 1340 × 836 |
| --- | --- |
| ![07](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/07-projects.png?raw=true) | ![管理](evidence/q31-windows/catalog-projects.png) |
| ![08](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/08-new-project.png?raw=true) | ![新建](evidence/q31-windows/catalog-new.png) |
| ![11](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/11-search.png?raw=true) | ![搜索](evidence/q31-windows/catalog-search.png) |

[消息正文匹配](evidence/q31-windows/catalog-text.png) · [1000 × 600 重开](evidence/q31-windows/catalog-reopened.png)

保留的差异包括隐藏和重新显示操作、列表中的 Agent 来源和正文摘要。图中数据来自模拟会话，背景是操作发生时的实际页面。仅在已加载的数据内搜索，不读取本机目录。未连接外部 Agent 或真实仓库。未进行实体键盘和多屏缩放验收。
