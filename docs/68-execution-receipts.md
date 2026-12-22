# LIVE-08 · 回看一次执行

在真实 Codex 会话标题栏选「执行记录」。最近一项默认展开。可在断开连接时读取，无需恢复连接。展开「查看来源」可核对结果、线程、轮次、决定及文件摘要。测试输出来自当时执行的命令，不会再次运行。

## 设计与实现

- [OpenSpec](../openspec/changes/execution-receipts/design.md) 对应 UI-01 至 UI-04。普通会话没有 taskId。排队、引导、提问与修改按执行归属。方案调整保留多轮引用，一次执行产生一份终态结果。项目、授权、结果均不依赖未来的 Bot。
- [持久化](07-storage.md)与[调用接口](05-contract.md)。执行状态按版本推进。消息分片沿用短期投影，决定、执行变更及结果回执长期保留。历史查询不推进业务消费位置。结果只引用已有材料，不复制源码与测试输出。
- 区分通过、失败、未执行、未知。没有发现测试时不会仅凭退出码零显示通过。若文件写入或验证中断，保留待核对状态。对有可比方案的未确认文件，可点击「只读核对文件」。宿主重新验证目录和分支并读取文件，仅保存比对结论。用户须自行核对实际执行者和未明命令。
- 旧库先备份，保留已有执行和原生映射。升级之前的执行缺少独立回执时只显示已有事实。消费者按序在同一事务应用一页和确认位置，不允许在该回调内发外部命令。

## 本地验收

官方 Codex 0.179.0 独立进程连接本地 Responses 服务。使用真实临时项目完成流式、引导、队列、重连、原生问题、两版方案和一次 node --test 后重开 SQLite。核对同一执行关联两个原生轮次、三次决定和一条通过结果。两个独立消费者分别按七条分页，各自仅处理目标结果一次。全程不需要真实账号额度。

## Windows 与 V0.1 结论

[f0bdd5a](https://github.com/tppioneer/Argus/commit/f0bdd5a) 已用 [0.172.0](https://github.com/tppioneer/Argus/actions/runs/50819312379/job/156837405604) 和 [0.179.0](https://github.com/tppioneer/Argus/actions/runs/50819312379/job/156837404872) 的 Windows 原生进程及 WebView2 验证上述主流程。[安装与升级](https://github.com/tppioneer/Argus/actions/runs/50819312379/job/156837405601)另行核对。[Windows 安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.41/Argus-Setup-Windows-x64.zip)。

- [验证后查看](evidence/live08/codex-records.png)与[退出再开查看来源](evidence/live08/codex-records-reopen.png)。结果仅一份，sum.js v2 的测试输出、退出码 0、两轮决定来源可读，模型请求总数仍为 8。首次脚本漏关弹窗，已更正退出顺序并复跑。
- 本地前端 32 项、契约连续回放 13 个事件、冻结基线 39 份、9 个 OpenSpec、Go 主流程与 vet 通过。V0.1 的 LIVE-05 至 LIVE-08 已完成受控主流程。写入限定可信项目内指定的单个现有源文件。命令限单次许可的测试，普通对话只读。
- 当前用户此前实测覆盖连接和收发。模型响应使用本地服务，未复验付费账号的端到端修复质量。真实 Bot、跨任务交付和外部服务验收仍按后续里程碑执行。
