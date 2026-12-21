# Q19 · 按 Agent 分开自动轮询

> 历史 Mock 记录，保留当时的交互和验收结论。后续产品按[新版原型与冲突裁定](63-my-bot-architecture.md)和[版本计划](02-roadmap.md#release-gates)实施。

## 界面和需求

按 [18 轮询池](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/specs/18.json)、[19 调度记录](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/specs/19.json)、[43 选择子 Agent](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/specs/43.json) 和 [53A 自动排队](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/specs/53A.json) 补齐 V0.3 与 V0.4 交互预览。

- 接入模拟 OpenCode 后，在「设置 → Agent 与模型」切换 Codex 和 OpenCode 轮询池。各自启用模型、调整同时分配数。切换时保留未保存的设置，统一保存。不设置 QPS。用已有的 DeepSeek V3.2 和原型的 Claude Sonnet 4.6、Gemini 3.1 Pro 作为 OpenCode 模拟候选。此处只演示模型标识和占用，不代表客户端检测到实际订阅。
- 新会话的统一下拉框分别提供两个 Agent 的自动和固定选项，显示当前预计模型。Bot 选择 OpenCode 后也能选自动轮询。串行仍为默认。派发后保留原 Agent，已关联报告不换执行者。调度记录显示实际 Agent、排队原因、分配过程和工作区。待选项目补选后仍归入原池。
- 自动任务先按 Agent 分池。每个池独立计算当前运行数、固定会话占用、候选、并发上限、最近命中模型和恢复时刻。保留同池内单会话优先、再按批次顺序。池满或受限时，仍检查其他池。固定任务继续串行，自动任务使用独立模拟工作区。等待用户时释放名额。限流时间到自动复查两个池，重开后的未发队列仍须手动继续。

## 契约与存储

沿用 ArgusPort v1。Codex 仍使用 Snapshot.pool，OpenCode 配置放入可选的 Snapshot.openCode.pool。旧记录缺少该字段时默认启用所有 OpenCode 样例候选。只保存已接入的池。poolSave 以一次命令写入两组配置，保留各自游标和受限时刻。startAuto 可传 agentId，省略时为 Codex。relaySubmit.modelId 和未分配模型使用 auto 或 auto:opencode。实际分配后替换为对应候选名。候选名在当前 Mock 目录中唯一。真实接入前需用提供方与稳定模型标识区分同名模型。

沿用 SQLite v3 检查点。选定项目后才申请名额。设置、任务、排队和分配在同一工作区事务保存。只创建模拟会话和工作区，不运行真实进程，不访问用户仓库，不调用外部模型服务。

## 主流程

1. 接入模拟 OpenCode，在设置保留 Codex 选项，把 OpenCode 同时分配数改为 1。Bot 选择 OpenCode 自动轮询后发送两个标题。核对一个运行、另一个等待，释放后按顺序选择下一模型。核对分配详情和独立工作区。重开后读取原结果。
2. 通过新会话下拉选择 OpenCode 自动轮询，检查预估与实际选择。主流程单测覆盖两个池同时派发。额外使用独立浏览器的模拟提供方通知演练限流和到期恢复。原生 Windows 与浏览器证据分开记录。

## 本地核对

- 独立 Chromium 预览完成三次打开。在[两个池之间切换](evidence/q19-browser/opencode-pool.png)保留未提交设置。Codex 保留两个名额，OpenCode 启用两个模型、同时分配一项。第一项使用 DeepSeek V3.2，[第二项等待](evidence/q19-browser/opencode-queued.png)，释放后自动使用 Claude Sonnet 4.6。[分配过程](evidence/q19-browser/opencode-record.png)记录等待及来源。[重开](evidence/q19-browser/opencode-pool-restored.png)后业务快照相同。[新会话预估](evidence/q19-browser/opencode-prediction.png)与实际选中的模拟模型一致。
- 另用独立 Chromium 模拟提供方受限时刻。Codex 的第二个候选先恢复。OpenCode [等待](evidence/q19-browser/opencode-limited.png)时，应用设置到下一次恢复的定时器。推进模拟时间后[自动分配](evidence/q19-browser/opencode-recovered.png)，Codex 仍保存其余未到期的限制。未使用真实账号或读取额度。
- 全新安装依赖后通过 20 项前端主流程和 13 个契约事件回放。其中双池主流程核实 OpenCode 排队期间 Codex 正常开始分析，三个独立工作区及两边的轮询游标各自对应原任务。Go SQLite 主流程、go vet、原型归属、Windows GUI 资源及 ZIP 完整性校验通过。便携包 SHA-256 为 `56f051e9ad344c891797a6bc037c79f229049cf4999e5833d4b568c942aa17dc`。

## Windows 验收脚本修正

[首次 Windows 运行](https://github.com/tppioneer/Argus/actions/runs/50697183361)完成安装升级及双池分配，关闭应用时超时。脚本查看第二项的调度记录后仍处于模态窗口，无法点击主窗口上的关闭按钮。现在先点「返回会话」，等待调度记录关闭并核实业务快照未变，再正常退出。修正仅涉及验收步骤。独立 Chromium 重跑通过，客户端与便携包未改变。

## Windows 实拍与冻结原型

[Windows 完整复验 50697803451](https://github.com/tppioneer/Argus/actions/runs/50697803451)通过。已下载核对[包含 150 张截图的归档](https://github.com/tppioneer/Argus/actions/runs/50697803451/artifacts/17394924803)，以下五张来自该次 WebView2 原生宿主。轮询池和调度记录在当前设置及对话窗口内打开，原型为整页布局。候选模型取自模拟目录。本次保留首次配置中的 DeepSeek 样例，两个 Agent 的模型名称互不重复。

| design-v0.0.1 | Windows 0.6.0.18 |
| --- | --- |
| ![18 轮询池](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/18-pool.png?raw=true) | ![OpenCode 轮询池](evidence/q19-windows/opencode-pool.png) |
| ![53A 排队](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/53A-model-queue.png?raw=true) | ![一项执行，一项等待空位](evidence/q19-windows/opencode-queued.png) |
| ![19 调度记录](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/19-log.png?raw=true) | ![等待后分配给下一模型](evidence/q19-windows/opencode-record.png) |

- 第一项在 DeepSeek V3.2 模拟分析后等待确认，第二项排队约 5 秒后使用 Claude Sonnet 4.6。核对两个模拟会话的工作区路径不同。Codex 的分配游标没有变化。
- [重开后的任务列表](evidence/q19-windows/opencode-pool-restored.png)来自临时用户目录内的 SQLite。关闭前后逐项核对整个业务快照。在 1000 × 600 视口通过[新会话选择 OpenCode 自动轮询](evidence/q19-windows/opencode-prediction.png)，发送后的实际分配与预估的 DeepSeek V3.2 相符。
- 另在独立 Edge 中演练模拟限流恢复。未对真实服务商限流、真实工作树或硬件缩放作验收。
