# Q25 · 独立会话回收前复核

## 范围与交互

V0.4 H02。参考冻结版 [66 回收选项](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/66.json)、[66A 清理前复核](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/66A.json)、[67 完成](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/67.json)和 [69 恢复](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/69.json)。沿用左下角「归档与回收」的单项目范围。独立会话只操作模拟快照，无磁盘占用采样，使用会话数、工作区数替代图稿中的示例 GB。

1. 默认「仅归档」一次完成。未选项目内的会话不参与。运行、等待决定、排队中的会话不可勾选。选清理后，同时列出待归档数、可清理数、保留数。若全部需保留，则继续提供仅归档。
2. 有可清理项时点「归档并清理」，同一弹窗显示「核对回收范围」。按当前项目一组列出会话、来源、分支和处理结果。受保护的目录列明原因，会话仍按所选归档。返回清单保留选择，关闭或返回均不下发命令。输入焦点先落在返回按钮，短窗口列表独立滚动。
3. 点「确认回收」后按回执显示归档数、清理数和保留数。已归档列表区分保留原目录和需新建目录的记录。恢复后保留原消息和结果，已清理的会话获得新的独立模拟工作区，明确提示原文件未恢复。

## 数据流

复核时冻结所选会话 ID 和可清理项各自的会话 ID、分支、目录和基线。不在清单内的目录不能在确认时新增。Mock 在变更快照前重新校验归属、会话可归档状态、分支、目录、基线和清理条件，保留共享目录及存在改动的工作区。仅对仍匹配的目录清除模拟引用。沿用 SQLite v3 的原命令回执及工作区快照，无表结构变化。整个流程不执行 Git 或磁盘删除。

## 验收路径

走通独立工作区分析、交接、选择归档、复核清单、确认、查看归档、恢复会话及重开。核对回收对象、保留分支、原消息和新工作区。继续使用已有仅归档主流程。分别记录 Chromium 与 Windows WebView2 结果。

## 本地结果

- 重新安装依赖后通过 TypeScript 构建、26 个主流程单测和 13 个连续事件回放。Go 与 SQLite 主流程、go vet、计划和冻结版 39 份参考校验通过。Windows x64 交叉构建的便携包已检查资源、ZIP 和 SHA-256。
- Chromium 隔离存储下[同时选中两条同名会话](evidence/q25-browser/cleanup-list.png)，核对[完整清单](evidence/q25-browser/cleanup-review.png)和[小窗口的确认操作](evidence/q25-browser/cleanup-compact.png)。第一次返回后勾选仍保留，快照未变化。再次确认后[归档两条，清理一个，保留一个](evidence/q25-browser/cleanup-complete.png)。Codex 原分支保留，OpenCode 独立工作区引用已清除。
- [从已归档列表恢复](evidence/q25-browser/cleanup-archive.png)后，按会话 ID 找回[重开后的新工作区](evidence/q25-browser/cleanup-restored.png)。原交接卡保留发生交接时的分支和目录，顶部显示当前恢复分支。原消息逐条一致，系统追加一条工作区说明。

## Windows 桌面结果

[Windows 回归 a644338](https://github.com/tppioneer/Argus/actions/runs/50717732929)通过安装、升级、重开及 WebView2 与 SQLite 主流程。已核对 [181 张截图的归档](https://github.com/tppioneer/Argus/actions/runs/50717732929/artifacts/17403372870)，SHA-256 为 `7ce5ac8e7f06798bde385a8ab1d361988ae84fad7ed7f95840b64a4ca4cd3b40`。安装包与便携包见[交付记录](21-windows-release.md)。

| 冻结设计 | Windows WebView2 · 单项目模拟工作区 |
| --- | --- |
| ![66A](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/66A-space-confirm.png?raw=true) | ![回收前复核](evidence/q25-windows/cleanup-review.png) |
| ![67](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/67-space-done.png?raw=true) | ![实际回执](evidence/q25-windows/cleanup-complete.png) |

从[项目清单](evidence/q25-windows/cleanup-list.png)选中两个同名会话，返回后再次打开[1000 × 600 窗口的复核弹窗](evidence/q25-windows/cleanup-compact.png)，确认操作完整可见。回执显示归档 2 条、清理 1 个、保留 1 个。[已归档列表](evidence/q25-windows/cleanup-archive.png)标明各自恢复方式。恢复时检查 Codex 原分支未变。[重开 OpenCode](evidence/q25-windows/cleanup-restored.png)核对原对话和新工作区路径。只验证本地 SQLite 内的模拟记录。未运行 Git、删除真实目录或测量释放空间。未开展实体键盘或跨屏测试。

下一步按 V0.4 复核独立会话从归档查阅原记录的路径。
