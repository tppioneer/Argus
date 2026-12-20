# Q06 · 历史会话右侧预览与续聊

## 对照与行为

对应冻结的 [07B](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/07B-preview.png) 和 [H01](18-history.md)。从项目历史列表或侧栏已展开的历史进入同一右侧预览。展示原会话标题、Agent、分支和最后一条内容。Mock 索引没有时间与历史分支字段，使用所绑定的工作区或项目分支并标明来源，不捏造时间。保留标题栏的模拟提示。面板宽度取工作区的 56%，最小 474 CSS px，内容上下滚动，底部操作始终可达。窄窗不压缩左侧列表。

- 仅查看和 Esc 关闭都不移动。单独点击移入沿用 organize，不发送内容。历史文本采用纯文本，消息中的只读代码和富卡片保留在完整会话。
- 输入框复用同一会话的窗口内草稿，保留 Shift + Enter 换行和输入法保护。发送成功后自动移入并定位原会话。禁止把同名会话当作同一来源。原模型不可用时不更换，保留输入。
- 预览使用原生模态焦点管理。恢复或切换后按标识读取当前快照。未核实的发送回到现有核对流程，不重复派发。

## 契约与存储

在 ArgusPort 的 send 命令上增加可选 fromHistory，包含 projectId、agentId 和 threadId。沿用 sessionId、previousTurnId、commandId 和文本。Mock 在开始轮次前核对来源、历史状态和原模型。同一个成功的工作区事务负责追加用户消息、启动新一轮、移除历史标记。仍使用同一个 sessionId 和 threadId，回执沿用 send。普通发送不附带来源。无需变更 SQLite 表或重写旧的检查点。

## 验收设计

1. 主流程在已索引的模拟会话发一条续聊，核对原线程、消息追加和移入结果。单独保留原有移入与交接流程。
2. Windows 工作台从历史列表打开预览，关闭后从树打开同一条，检查草稿。发送后核对原线程、原 Agent 和原始消息，新一轮等待问题时重启，确认只多一条用户消息。
3. 保留 1340 × 836 与 1000 × 600 预览截图，对照 07B。验收仅使用本地样例，不访问真实历史。

## 对照修订

预览下方的项目页沿用当前操作，面包屑随历史页签更新。修改项目显示名的省略号与标题在同一行，只有新建会话使用主按钮样式。历史抽屉打开时，其余面板不接收输入，遮罩与工作区实际左边缘对齐。

## Chromium 记录

- 通过 `npm run verify:preview -- --history` 操作两个同名的模拟历史会话。打开[1340 × 836 预览](evidence/q06-browser/history-drawer.png)并填写草稿，Esc 关闭未改变快照。从树打开[1000 × 600 预览](evidence/q06-browser/history-drawer-compact.png)，草稿仍在，发送按钮可见。
- 从 Codex 发出一条消息，OpenCode 记录逐项不变。两个会话数量不变，原线程保留旧消息，新增一条用户消息。[重开后的待处理](evidence/q06-browser/history-resumed-reopened.png)和关闭前的完整快照一致。
- 主流程单测初次把末尾的流式回复占位当作用户消息。改为比对所有新增用户消息后，15 项主流程通过，13 个事件回放保持一致。Go 存储、go vet、Windows GUI 和便携包 SHA-256 核对通过。
- 桌面复验入口为 Windows 工作流中的 `node scripts/windows-walkthrough.mjs --history`，使用独立临时用户目录和 SQLite。当前只提供模拟历史，未接入第三方执行者。

## Windows 验收启动顺序

[3261e3c 的 Windows CI](https://github.com/tppioneer/Argus/actions/runs/50665321895) 完成 Edge、构建、安装升级与安装包上传。随后桌面验收的第一个窗口在 DevTools 列表中已出现，Playwright 初始读取仍为 about:blank，未进入实际操作。修订验收宿主的连接步骤，在同一临时用户、同一验收进程的既有连接上等待 Wails 页面完成导航，然后按原要求等待 Windows 标记。等待有明确时限，进程退出立即报错。该修订不改变产品代码或 0.6.0.7 二进制。

## Windows WebView2 实拍与对照

[10b0582 的 Windows 复验](https://github.com/tppioneer/Argus/actions/runs/50665729251)全部通过。安装升级、WebView2 桌面操作、SQLite 关闭与重开均用临时用户执行。取回[全部 94 张实拍](https://github.com/tppioneer/Argus/actions/runs/50665729251/artifacts/17382680245)，截图 ZIP 的 SHA-256 为 `a2998a56d0791c970e46d87db3d4bc6c87353bc126ee26c5d66ceb3793527dd6`，与 Actions 产物一致。以下四张为原始 PNG。标题和消息使用登录样例，原型外框、模拟标记和历史元数据存在差异。

| 冻结的 07B | 1340 × 836 原生预览 |
| --- | --- |
| ![历史预览原型](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/07B-preview.png?raw=true) | ![同一条历史的右侧预览](evidence/q06-windows/history-drawer.png) |

### 关闭后从侧栏重新打开 · 1000 × 600

![输入框保留未发送的文字](evidence/q06-windows/history-drawer-compact.png)

### 发送后原线程进入项目 · 1000 × 600

![同名的另一条会话仍在历史中](evidence/q06-windows/history-resumed.png)

### 重启后恢复原问题和待处理 · 1340 × 836

![重启只恢复一次用户消息](evidence/q06-windows/history-resumed-reopened.png)
