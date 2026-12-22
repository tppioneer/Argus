# Q21 · 独立会话的模拟工作区

> FIX-14 更新见 [本机工作台](111-workbench-issues.md)。当前从草稿直接发送，独立工作区选项在输入框下方。以下分配预览仅记录历史版本。

> 历史 Mock 记录，保留当时的交互和验收结论。后续产品按[新版原型与冲突裁定](63-my-bot-architecture.md)和[版本计划](02-roadmap.md#release-gates)实施。

## 需求与设计

V0.3 要求同一项目能并发处理多条任务，修复和验证各自在自己的工作区进行。沿用冻结图 [15 的分配预览](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/screenshots/15-auto-preview.png)和 [64 的回收归属](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/screenshots/64-space-list.png)。本次扩展仅用于独立会话的首条自动轮询任务。

- 任务预览在模型下方增加一个默认未选的「使用独立工作区」复选框。当前项目和来源分支始终可见。选择后说明将单独分配模拟分支和目录。返回编辑时，选项随本窗口的项目草稿保留。切换固定模型仍直接发送。成功新建后下一条任务回到默认值。
- 预览不写库。明确确认时即使需要排队，也以此刻的项目基线创建一份独立的模拟工作区，等待分配期间就能在标题栏辨认分支。后续释放名额或再次对话不更换工作区。模型占用窗口显示独立分支与目录，来源会话的方案和命令分别确认。
- 继续使用现有归档回收流程。结束分析保留工作区，仅归档时也保留。清理时跳过共享目录与未合并改动。当前实现只处理模拟记录，不创建或删除磁盘目录，不执行 Git 或项目命令。跨 Agent 交接仍只传递上下文，不迁移本次模拟改动。

## 状态与存储

在 startAuto 上增加可选布尔值 isolated。确认时根据已打开项目和新会话 ID 填写 Session.workspace。来源项目的 id 保留，branch 为 argus/ 加会话 ID，path 为模拟工作树根目录下的会话子目录，初始 baseRevision 取当时项目值。复用既有分配、方案、验证和回收逻辑。调度仅改变模型绑定，模拟修复只更新本会话的基线。现有 Go SQLite v3 保存会话快照与回执，不新增表。既有草稿以外不存储用户偏好。

## 主流程验收

1. 用同一模拟项目提交两条独立自动任务，检查各自的分支、路径、模型与初始基线。仅批准一条任务，核对命令目录，另一会话和项目基线不变。
2. 在预览勾选、返回编辑、再次确认。在模型占用弹窗、方案、单次命令授权和重开后的会话中核对同一个工作区。Windows 用隔离用户运行 WebView2 与 SQLite。

占用窗口中的任务摘要跟随最近一条正常任务消息。选择题回复、引导和审批记录不替换任务正文，重开后仍可核对本次操作对应的任务。

## 本地验证

执行 npm ci、npm run verify 后通过 22 项前端主流程、13 个契约事件、Go 存储主流程、go vet、39 份冻结参考核对和 Windows GUI 文件检查。便携 ZIP 的 SHA-256 为 `88b7343bac36701e6e303fc7398e4a41a45484091e983e1bd0492b1a859b5034`。

- 主流程单测核实同项目同时运行的两条会话分别使用两个模型、两个工作区。仅批准其中一条任务后，另一会话与项目基线未改变。
- Chromium 分别运行 `npm run verify:preview -- --worktree` 和 `npm run verify:preview -- --allocation`。检查[返回编辑保留选择](evidence/q21-browser/worktree-preview.png)、[本次分支与目录](evidence/q21-browser/worktree-branch.png)、[授权目录](evidence/q21-browser/worktree-permission.png)和[重开结果](evidence/q21-browser/worktree-restored.png)。初次检查发现重开时占用窗口显示了选择题答案，已修正并重跑。默认使用项目目录的分配与释放流程也已通过。本地浏览器仅使用隔离存储。

## Windows 原生实拍与对照

[fa1768e 的 Windows 回归](https://github.com/tppioneer/Argus/actions/runs/50703408133)通过安装升级、WebView2 主流程和 SQLite 重开。[截图归档](https://github.com/tppioneer/Argus/actions/runs/50703408133/artifacts/17397384831)包含 158 张图，SHA-256 为 `5e1aa1616545db16b7b1c261bf88181af0c02a08d9801a69e194ef3af9452e83`。以下前三张实拍为 1340 × 836 客户区。

| 冻结原型 V0.0.1 | Windows 0.6.0.20 |
|---|---|
| ![15 预览本次分配](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/15-auto-preview.png?raw=true) | ![首条任务勾选工作区](evidence/q21-windows/worktree-preview.png) |
| ![17 运行中的模型](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/17-release.png?raw=true) | ![第二条任务的分支和路径](evidence/q21-windows/worktree-branch.png) |
| ![23 命令授权](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/23-permission.png?raw=true) | ![核对目录并单独决定](evidence/q21-windows/worktree-permission.png) |

首条任务预览使用 GPT-5.4，第二条使用 GPT-5.3-Codex。复选框和目录是本项对分配弹窗的扩展。命令卡展示登录样例的验证命令。第二条任务完成模拟修复后，工作区基线单独更新。原项目和第一条任务的工作区保持不变。

重开后在 1000 × 600 客户区核对第二条的任务正文、分支 `argus/session-6` 和目录 `C:\ArgusMock\worktrees\session-6`。此时模型名额已释放，单次命令仍在等待授权。核对两条会话的 SQLite 快照后，仅允许第二条模拟验证，第一条保留在原问题上。

![重开后仍可核对第二条任务及其工作区](evidence/q21-windows/worktree-restored.png)

以上用 Windows CI 主机验证桌面行为。实际 Git 工作树、外部模型、真实命令执行、实体键盘中文输入及跨屏缩放不在本次验证范围内。
