# Q30 · 统一设置中心

## 界面和交互

V0.5 对照冻结 [P01–P07](https://github.com/tppioneer/Argus/tree/design-v0.0.1/design/specs)。左下角齿轮打开常规，用户名称打开个人资料。移除项目树里的独立 Agent 列表，首次启动引导仍负责接入。一个模态窗口包含侧栏、设置搜索、右侧滚动区和底部操作区。1000 × 600 下操作区保持可见。搜索匹配分类和功能关键词，选择后保留同一份编辑草稿。

| 页面 | 行为 |
| --- | --- |
| 常规 | 三种主题即时预览。网页链接与 Markdown 分开设置。启动时继续上次会话或显示项目列表。标题栏关闭按钮可选择退出或最小化到任务栏，默认退出。当前宿主没有系统托盘，保留 Windows 原生退出行为。 |
| 通知与专注 | 提醒时机和预览、合并待处理或逐项提示、是否附带已完成会话数量。只在应用内提示，不抢输入焦点。 |
| Agent 与模型 | 保留模拟接入、按执行者独立选择轮询模型和并发名额、查看调度记录。星标用于设置新会话默认模型，取消后沿用上次选择。历史索引按 Agent 选择关闭、仅现有项目或包含后续项目，停用不清除已有会话。 |
| 项目与会话 | 默认工作模式为单个 Agent。导入的历史默认折叠。独立工作树偏好适用于新建自动轮询会话，允许逐会话覆盖。归档与回收沿用原有复核入口。 |
| 关于 Argus | 显示 Windows 版本、本地存储与模拟范围。 |
| 个人资料 | 编辑显示名称，完成后更新工作台和设置侧栏。仅当前用户目录有效。 |

完成前不提交命令。取消、关闭和 Escape 放弃草稿并恢复外观。恢复本页默认值只改当前草稿，不清除历史或断开接入。进入归档与回收前若有未保存内容，明确提示先完成或取消。新设置不更改原会话、既有工作树、会话级模型或消息草稿。

## 存储及同步

主题和提醒时机继续使用 ui_settings。现有打开方式、轮询池等业务选项仍由 Mock 端口处理。新增桌面默认值保存在 SQLite v3 的 mock_runtime.extensions，旧库缺省沿用此前的行为，无需迁移。点击完成后在工作区串行队列中先将变更应用到临时快照，Go 的 SaveSettings 在同一事务保存偏好与变更后的检查点，提交之后才发布事件。只修改 UI 偏好沿用原保存路径，不产生工作区事件。浏览器预览使用独立开发存储。真实仓库、外部程序、系统通知和 Agent 均不接入。

## 主流程

验证更改外观后取消、搜索与跨页编辑、保存并重开、设置默认应用、模型池、索引范围、档案名称和历史折叠。检查普通与小窗口，核对原会话及草稿。记录 Chromium 与 Windows 宿主结果。

## 本地记录

前端 30 项主流程、13 个契约事件回放、Go 存储主流程、go vet 和 39 份冻结参考核对通过。Go 通过同一 SaveSettings 调用写入深色、提醒偏好、昵称和默认工具，重开临时 SQLite 后核对内容。Windows x64 便携包的 GUI 子系统、清单、图标与 ZIP 完整性检查通过。

Chromium 的独立预览存储完成历史会话及通知主流程。取消深色预览后原快照不变。跨页选择 Chrome、Visual Studio Code、提醒、星标、索引及工作树偏好，用「显示名称」搜索个人资料，编辑时工作区快照不变。完成后原问题、会话和输入草稿保留。重开核对偏好与历史默认展开，1000 × 600 下窗口行为下拉框完整位于底栏上方。

[常规](evidence/q30-browser/settings-general.png) · [专注](evidence/q30-browser/settings-focus.png) · [模型](evidence/q30-browser/settings-models.png) · [项目](evidence/q30-browser/settings-projects.png) · [资料](evidence/q30-browser/settings-profile.png) · [保存后](evidence/q30-browser/settings-applied.png) · [小窗口下拉菜单](evidence/q30-browser/settings-dropdown.png)

## Windows 验收与设计对照

[f746618 的 Windows 回归](https://github.com/tppioneer/Argus/actions/runs/50741819451)通过。Windows 生产包完成安装、升级和重开。Wails 验收宿主使用 WebView2 和 SQLite 核对跨页编辑、取消预览、确认保存、显示名、原会话和重启恢复。版本为 0.6.0.29，未签名。[安装包和校验值](21-windows-release.md)。

[完整截图归档](https://github.com/tppioneer/Argus/actions/runs/50741819451/artifacts/17413051852)共 228 张 PNG，ZIP 的 SHA-256 为 `9045606cd0c9c3781703723b61bcd21a329b778bbffc804414b8442678905585`。左列是冻结图稿，右列是 1340 × 836 的应用客户区。单独查看[保存后的侧栏](evidence/q30-windows/settings-applied.png)、[1000 × 600 小窗口](evidence/q30-windows/settings-compact.png)及[下拉菜单](evidence/q30-windows/settings-dropdown.png)。

| 冻结原型 | Windows WebView2 |
| --- | --- |
| ![P01](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/P01-notifications.png?raw=true) | ![通知与专注](evidence/q30-windows/settings-focus.png) |
| ![P02](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/P02-codex.png?raw=true) | ![Agent 与模型](evidence/q30-windows/settings-models.png) |
| ![P03](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/P03-projects.png?raw=true) | ![项目与会话](evidence/q30-windows/settings-projects.png) |
| ![P04](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/P04-open-with.png?raw=true) | ![常规](evidence/q30-windows/settings-general.png) |
| ![P05](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/P05-dark.png?raw=true) | ![深色](evidence/q30-windows/settings-dark.png) |
| ![P06](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/P06-about.png?raw=true) | ![关于](evidence/q30-windows/settings-about.png) |
| ![P07](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/P07-profile.png?raw=true) | ![个人资料](evidence/q30-windows/settings-profile.png) |

Agent 页沿用现有双执行者轮询池，使用两个 Codex 模拟模型。应用内提醒按待处理项目合并或逐项显示。关闭按钮可设为最小化到任务栏，当前未提供托盘驻留。Windows 主流程使用默认退出选项，未实测手动最小化。没有启动真实 Agent、读取用户项目或改动系统默认关联。实体键盘及多显示器缩放仍需单独验证。
