# Q26 · 已归档会话查阅

## 交互与取舍

V0.4 独立会话。参照冻结版 [68 查阅原记录](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/68.json)、[69 恢复](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/69.json)和 [69A 继续会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/69A.json)。沿用「归档与回收 → 已归档会话」单项目入口，扩大原弹窗显示双栏。当前项目可从归档与回收中切换。只读查阅不切换底层活动会话，也不恢复工作区。

1. 左栏按标题、分支、会话编号、Agent 搜索。点标题只选中右侧阅读对象，勾选框独立决定批量恢复范围。更换搜索条件清空批量勾选，防止对隐藏对象执行恢复。全选只选可见记录。
2. 右栏显示项目、会话编号、归档分支、消息、业务选择、报告和修改结果。多轮结果、变更、文件行号和验证输出复用现有组件。只展示本地留存的内容，提交提示词按原消息呈现，不虚构提交或合并记录。按 Escape 从代码回到变更，再返回对话，保留搜索和勾选。没有发送框、快捷提交或执行入口。
3. 底栏说明原工作区是否保留。无勾选时可直接恢复正在阅读的会话。勾选后显示所选数量及需新建工作区的数量，操作只针对勾选项。恢复后显示回执，沿用原线程和消息，从项目列表续聊。

## 存储与接口

归档时在删除工作区引用前保存分支，恢复后移除归档元数据。已有归档依次沿用保存的分支、仍在的工作区分支或项目分支。已清理且缺少旧记录时显示「原分支未记录」。沿用 SQLite v3。只读浏览使用本地快照，按项目和会话 ID 定位，按线程与报告版本读取结果。恢复复用 manageSpace。无新命令，无外部 I/O。

## 验收路径

在两个同名的模拟会话归档后，按分支查找已清理的会话，核对原交接记录。查看另一条的选择、报告、差异、代码、验证和只读状态。比较查阅前后的快照，检查返回后的勾选与焦点。继续原恢复与重开流程。

## 本地验证

- npm ci、严格 TypeScript 构建、26 项前端主流程、13 个连续事件回放、Go 与 SQLite、go vet、计划和冻结版 39 份参考校验通过。归档主流程核对了原分支入库与恢复时移除归档字段。Windows x64 便携包已检查资源、压缩包和 SHA-256。
- Chromium 隔离存储下按[已清理的原分支查找](evidence/q26-browser/archive-branch.png)，在[小窗口](evidence/q26-browser/archive-compact.png)切换同名会话。核对[对话](evidence/q26-browser/archive-conversation.png)、[报告](evidence/q26-browser/archive-report.png)、[逐行差异](evidence/q26-browser/archive-diff.png)、[TSX 代码](evidence/q26-browser/archive-code.png)和[验证输出](evidence/q26-browser/archive-verification.png)。关闭详情后焦点回到原按钮，所选会话仍保持勾选。查阅前后快照一致，随后批量恢复和重开通过。

## Windows 桌面结果

[Windows 回归 981c447](https://github.com/tppioneer/Argus/actions/runs/50721332449)通过安装、升级、重开和 WebView2 与 SQLite 主流程。已校验 [188 张截图的归档](https://github.com/tppioneer/Argus/actions/runs/50721332449/artifacts/17404826895)，SHA-256 为 `8dc5d5f41e91a2ff7dbec02569bed467c02b35225527153698cbca45084606af`。安装包与便携包见[交付记录](21-windows-release.md)。

| 冻结设计 | Windows WebView2 · 当前项目 |
| --- | --- |
| ![68](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/68-space-archive.png?raw=true) | ![从归档查阅会话](evidence/q26-windows/archive-conversation.png) |

- 1000 × 600 下按[原分支搜索](evidence/q26-windows/archive-branch.png)，清除搜索后切换至[同名的另一条会话](evidence/q26-windows/archive-compact.png)。左侧显示来源和会话编号，底部保留恢复入口。
- 1340 × 836 下展开[分析报告](evidence/q26-windows/archive-report.png)，核对[差异](evidence/q26-windows/archive-diff.png)、[代码与行号](evidence/q26-windows/archive-code.png)、[验证输出](evidence/q26-windows/archive-verification.png)。确认只读阶段工作区快照无变化，随后批量恢复，通过 SQLite 重开。另在[深色模式](evidence/q26-windows/archive-restore.png)恢复单条保留原工作区的会话，消息与归档前一致。
- 保留单项目弹窗和多选控件，截图使用模拟登录任务。无真实仓库、分支恢复或提交验证。本轮不涉及实体键盘或跨屏测试。

下一步按 V0.5 核对独立会话的快捷提交和当前执行者收到的提示词。
