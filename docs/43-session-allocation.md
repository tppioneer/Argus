# Q20 · 独立会话的模型分配与释放

> FIX-14 更新见 [本机工作台](111-workbench-issues.md)。当前从草稿直接发送，独立工作区选项在输入框下方。以下分配预览仅记录历史版本。

> 历史 Mock 记录，保留当时的交互和验收结论。后续产品按[新版原型与冲突裁定](63-my-bot-architecture.md)和[版本计划](02-roadmap.md#release-gates)实施。

## 需求与交互

对照 [15 分配预览](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/specs/15.json)、[16 下一次分配](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/specs/16.json) 和 [17 释放名额](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/specs/17.json)。范围为「新建会话 → 单个 Agent → 自动轮询」。固定模型和现有会话的发送行为保持原样。

- 自动轮询的第一条消息用 Enter 或发送按钮提交到「单个 Agent · 任务预览」。显示项目、分支、任务原文、Agent、候选模型和当前负载。预览不创建会话或占用模型。没有空位时说明等待原因，确认按钮显示「确认排队」。返回编辑或 Esc 保留正文和输入位置。
- 用户明确确认后，才执行 startAuto，按当时的占用和所属 Agent 的轮询池选择。正在分析的独立自动会话可以从标题栏打开「模型占用」。显示实际模型和会话原文。结束会话会停止当前只读分析并释放当前占用，可回看原记录或主动重试。已经排队的后续消息保留并暂停。其他等待分配的独立会话可在空位释放后继续。等待用户或已停止时显示「已释放」，模型仍可供其他会话选择。
- 沿用现有 Mock 标识、主题、键盘规则和模态窗口。长任务内容独立滚动。推理强度不在现有契约中，不展示虚构值。窗口中的模型信息只针对当前会话，不能据此推断其他会话的授权。

## 软件设计与契约

预览读取工作区快照的同一份 inspectPool 结果。任务原文保留在当前草稿，尚未发送的预览不落库。窗口打开期间根据其他任务进度刷新候选。确认时复用现有导航操作锁和 startAuto。标题栏入口仅限带独立分配记录的自动会话。新增 endAuto，以 sessionId 和 turnId 对应当前运行中的独立只读分析。服务端再次检查执行阶段，等待问题、报告审批、命令许可和修复流程不会由此解除。沿用现有停止状态和调度器，状态、回执、名额释放后的下一次分配一起写入 SQLite v3。不会执行真实命令或改变本机项目。

## 验收

演练预览、返回编辑、确认、查看负载、释放以及下一次预估。比较确认前后的快照，检查已释放状态、原消息、轮询顺序和重开。使用独立 Chromium 和 Windows WebView2，按场景保留实拍。只运行主流程单测。

## 本地验证

- 临时 Chromium 预览按单会话流程操作。进入[任务预览](evidence/q20-browser/allocation-preview.png)，确认显示完整原文、项目与候选模型。返回编辑后检查输入焦点、选区与工作区快照，确认没有发送。第一次演练发现输入选区没有可靠恢复，已在打开前保存选区、方向和滚动位置，关闭后复原并重跑验证。
- 重新打开后确认分配，查看[本次模型占用](evidence/q20-browser/allocation-running.png)并结束只读分析。核对[释放结果](evidence/q20-browser/allocation-released.png)和原会话消息。[下一次分配](evidence/q20-browser/allocation-next.png)从 GPT-5.4 轮换到 GPT-5.3-Codex。
- 全新安装依赖后 21 项前端主流程、13 个契约事件回放、Go SQLite 主流程、go vet、基线静态核对与 Windows GUI 文件检查通过。新增的独立会话主流程在一个名额下依次提交两次任务。结束第一项后自动分配第二项，恢复快照后首项已停止，第二项仍在运行。便携包 SHA-256 为 `047151f4f3f8bad49bf039f86e1d07da23f7953136e856e80a6aecee7c8ad944`。

## Windows 原生验证与原型对照

[构建 0fdb74d](https://github.com/tppioneer/Argus/actions/runs/50700115249) 通过 Windows WebView2 主流程、安装升级和重开验证。[截图归档](https://github.com/tppioneer/Argus/actions/runs/50700115249/artifacts/17396551334) 共 154 张，以下四张为本项 1000 × 600 客户区实拍。归档 SHA-256 为 `6276598362695c23957eb577773d7e3b2a42131540df28b379c07051448c9ff5`。

| 冻结设计 V0.0.1 | Windows 0.6.0.19 |
|---|---|
| ![15 任务预览](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/15-auto-preview.png?raw=true) | ![任务预览](evidence/q20-windows/allocation-preview.png) |
| ![16 下次轮询](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/16-auto-next.png?raw=true) | ![下次轮询](evidence/q20-windows/allocation-next.png) |
| ![17 结束会话](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/17-release.png?raw=true) | ![运行中的占用](evidence/q20-windows/allocation-running.png) |

返回编辑后，工作区快照和原选区保持不变。确认后 OpenCode 的 DeepSeek V3.2 占用一个会话。结束分析后原 ID 和首条消息保留，状态为 stopped。下一次新建会话时预估使用 Claude Sonnet 4.6。

![已释放，仍可查看原消息](evidence/q20-windows/allocation-released.png)

原型使用 Codex，Windows 演练使用 OpenCode，以核对不同 Agent 的独立轮询池。原型中的推理强度暂缺对应字段，预览仅列出已支持的参数。分配与释放只改变 Mock 会话状态，不连接模型服务或消耗额度。针对分配状态的重开验证由本地主流程测试覆盖。
