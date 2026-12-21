# Q22 · 跨 Agent 交接

## 设计范围

补齐 V0.4 独立会话交接。依据冻结设计 [H01B 新会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/screenshots/H01B-new.png)、[H01C 已有会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/screenshots/H01C-existing.png)、[H01D 接手](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/screenshots/H01D-continued.png)、[H01G 业务决定](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/screenshots/H01G-decision.png)。

1. 在悬浮球选择「切换 Agent」。弹窗展示项目、来源分支、目标和模型、已确认的业务选择、分析摘要和报告引用。可附交接备注，取消即丢弃。只在确认时下发一次。弹窗正文独立滚动，窄窗口保留底部操作。
2. 默认新会话，按已接入的另一种模拟 Agent 选择首个模型。来源为独立工作区时，为接手会话从同一项目基线新建独立模拟分支与目录。原工作区的模拟改动仅留在原会话，界面明确提示，避免无意切回共享目录。
3. 已有会话须由用户明确选择。仅展示同项目、同工作目录、同分支且使用另一 Agent 的空闲项目会话。跳过待决定、有排队、在运行、归档或尚未移入的历史。保留目标原标题、模型、消息、草稿与轮次记录。来源与目标不交换原有授权，目标按新任务的已确认业务选择重新分析。
4. 接手卡以当时的任务、分支、接手目录、备注和业务选择为准。多次交接只提取最近任务的上下文，报告引用不复用审批。来源仍可回到原问题处理。只读回看与变更快照按独立需求处理。

## 软件与数据

沿用 handoff 命令和 SQLite v3。可选 target 同时包含目标 ID 和先前的轮次 ID，未提供则新建。可选 note 去除两端空白。服务端重新检查来源轮次、目标轮次和空闲状态。目标原线程追加一条带结构化交接信息的用户消息并进入分析，收据返回目标 ID 和新轮次。同一命令由既有收据机制去重。保留旧 Session.handoff 用于恢复来源与业务选择。新接手消息作为当前任务的起点，避免早期选择和报告影响当前需求。快照不含来源草稿、队列、命令许可或文件副本。

## 验收

用两条模拟会话验证已有会话继续、原消息与目标草稿保留、业务选择与备注传递、重开不重发。独立目录验证新建接手后工作区互不覆盖，原会话仍保留验证结果。继续使用默认关闭的标准环境，仅运行主流程单测。

## 本地验收

- 新装依赖，通过 24 个前端主流程、13 个契约事件、Go 存储主流程、go vet、39 份参考文件核对与 Windows GUI 文件检查。便携 ZIP 的 SHA-256 为 `c2a01e940e0551b7cd5ee948630cfeda872b3853f9930a5cd580f42d8ce7b2ac`。
- Chromium 以临时存储运行 `npm run verify:preview -- --handoff`。Codex 确认「创建独立账号」，[新建 OpenCode 会话](evidence/q22-browser/switch-new.png)。再附上备注[交回已有的 Codex 会话](evidence/q22-browser/switch-existing.png)。核对[接手卡](evidence/q22-browser/switch-received.png)、两个会话的原消息与各自草稿。关闭窗口后重新打开，核对[已保存交接](evidence/q22-browser/switch-reopened.png)与整个快照。生成的新报告包含已选业务要求，重新等待审批。草稿仅在本窗口保留。
- `npm run verify:preview -- --worktree` 用第二条独立任务完成模拟验证后[切换 Agent](evidence/q22-browser/switch-isolated.png)。接手者使用[新的独立工作区](evidence/q22-browser/switch-isolated-card.png)，原会话的工作区和结果保持不变。首次检查时 1000 × 600 下备注区需滚动，调整了小窗口间距并重跑两组流程。

## Windows 实拍与原型对照

[8a9b222 的 Windows 回归](https://github.com/tppioneer/Argus/actions/runs/50707037561)通过安装升级、WebView2 交接、SQLite 保存及重开。[截图归档](https://github.com/tppioneer/Argus/actions/runs/50707037561/artifacts/17398713414)有 164 张图片，SHA-256 为 `32bd30897d8e8f13dbe54e313db34b5cd630aa70ebccec274e0f15618762e635`。

| 冻结原型 V0.0.1 | Windows 0.6.0.21 |
|---|---|
| ![H01B 新会话](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H01B-new.png?raw=true) | ![Codex 交给 OpenCode](evidence/q22-windows/switch-new.png) |
| ![H01C 已有会话](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H01C-existing.png?raw=true) | ![OpenCode 交回原 Codex 会话](evidence/q22-windows/switch-existing.png) |
| ![H01D 接手](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H01D-continued.png?raw=true) | ![接手卡及原窗口草稿](evidence/q22-windows/switch-received.png) |
| ![H01G 业务选择](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H01G-decision.png?raw=true) | ![独立分支交接预览](evidence/q22-windows/switch-isolated.png) |

前三张实拍使用 1340 × 836，最后一张使用 1000 × 600。演练中可用的另一种 Agent 只有一个，显示模拟 Codex 或 OpenCode。与图稿中的共享改动样例不同，独立工作区从项目的当前基线新建，不复制原有改动。卡片显示来源分支、当前分支和接手目录。当前版本保留原会话可操作，不自动迁移未决请求。

| 1000 × 600 下重开已有会话 | 独立工作区的接手卡 |
|---|---|
| ![重开已有会话](evidence/q22-windows/switch-reopened.png) | ![分支与目录](evidence/q22-windows/switch-isolated-card.png) |

Windows 重开后核对了原线程 ID、已确认要求、交接备注及完整工作区快照，随后继续生成报告，确认仍须审批。另一组交接从 argus/session-6 进入 argus/session-27，原会话记录和模拟验证结果保持不变。此处验证限于 Windows CI 与模拟数据，未调用外部模型、真实 Git 或用户文件。
