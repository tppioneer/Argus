# Q32 · 从会话标题整理会话

## 设计决策

对照冻结 [10](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/10.json) 和 [07F](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/07F.json)。独立会话的标题旁保留下拉箭头。点击标题使用统一 Dropdown，提供置顶、重命名、移回历史、移至项目、归档。归档可恢复，不另提供物理删除。已归档会话继续只读。标题过长时缩略，状态和输入框保持可见。重命名和移动均需确认。取消保留原会话、列表位置和输入草稿。

移动用于整理会话列表。整理位置与执行目录分开保存。选择一个已打开的项目作为展示位置，展示完整路径，并在确认前标明原工作项目及路径。移动后在目标侧栏和项目页显示，保留来源标记。搜索可按两边的项目名与目录找到同一记录。回到原项目等同于撤销移动。窗口面包屑、待处理、执行、交接、工作树、报告、审批、归档与回收始终绑定工作项目。旧会话不能把授权或代码改动带进另一仓库。归档后按工作项目查阅，恢复回之前的列表位置。导入会话移回历史时撤销置顶和移动，返回来源项目的历史列表。

## 数据及主流程

新增可选的 Session.listProjectId。未填写时展示在 projectId。项目管理计数和项目页使用同一个展示位置函数。保存只变更 mock_sessions JSON 的名称或位置，不增加表。旧库按原项目显示。置顶、移回历史和归档复用已有命令和可用性约束。标题操作不触发任何新消息。单执行者也可置顶。

核对独立会话的标题菜单、置顶、重命名、跨项目整理、搜索、原问题和草稿、重启后的工作项目与整理位置。沿用 Windows 临时用户目录与独立开发预览。

## 本地记录

0.6.0.31 的 32 项前端主流程、13 个契约事件回放、Go 存储主流程、go vet、39 份参考和 x64 便携版文件结构校验通过。Chromium 预览核对整理前后消息、线程、待处理问题和工作项目不变，当前窗口草稿仍在。重新打开后列表位置、置顶和新标题保留，未发送草稿按原约定仅在当前窗口保留。

首次从搜索结果移入历史会话时，来源项目仍折叠。已改成移入成功后展开，重跑确认可从侧栏直接打开，完成归档、恢复、移回历史。核对另一会话的待处理记录不变。

[菜单](evidence/q32-browser/session-menu.png) · [重命名](evidence/q32-browser/session-rename.png) · [移动](evidence/q32-browser/session-location.png) · [移动后](evidence/q32-browser/session-filed.png) · [搜索](evidence/q32-browser/session-lookup.png) · [重开](evidence/q32-browser/session-reopened.png) · [归档](evidence/q32-browser/session-archive.png) · [移回历史](evidence/q32-browser/session-returned.png)

## Windows 验收

[536b54d 的 Windows 回归](https://github.com/tppioneer/Argus/actions/runs/50747693625)通过。生产安装包完成安装、覆盖升级和重开。[下载与校验值](21-windows-release.md)。Wails 验收宿主使用 WebView2 和临时 SQLite 重复上述流程。核对 1340 × 836 的会话标题与操作菜单，1000 × 600 重启后仍能看到原待处理请求和底部输入框。[完整截图归档](https://github.com/tppioneer/Argus/actions/runs/50747693625/artifacts/17415987107)共 241 张 PNG，ZIP 的 SHA-256 为 `68ffc2c7c4b26f9202257eb767d364b44b06841eb9e635af5e42ac8bf539a730`。

| 冻结原型 10 | Windows WebView2 |
| --- | --- |
| ![整理会话](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/10-sessions.png?raw=true) | ![会话菜单](evidence/q32-windows/session-menu.png) |

| 操作 | 结果 |
| --- | --- |
| [改名](evidence/q32-windows/session-rename.png)与[移至项目](evidence/q32-windows/session-location.png) | [移动后保留原工作项目和草稿](evidence/q32-windows/session-filed.png) |
| [按列表项目查找](evidence/q32-windows/session-lookup.png) | [小窗口重开，原问题仍待处理](evidence/q32-windows/session-reopened.png) |
| [另一个会话归档](evidence/q32-windows/session-archive.png) | [恢复后移回历史](evidence/q32-windows/session-returned.png) |

验收使用模拟项目。与冻结稿相比，标题菜单复用统一选择组件，保留可恢复的归档动作，省略不可恢复的删除动作。移动只更改展示位置。没有启动外部执行者或操作磁盘目录，实体键盘和多屏缩放仍需单独验收。
