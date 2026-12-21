# Q07 · 自动轮询的选择依据与受限等待

> 历史 Mock 记录，保留当时的交互和验收结论。后续产品按[新版原型与冲突裁定](63-my-bot-architecture.md)和[版本计划](02-roadmap.md#release-gates)实施。

对照 [18 轮询池](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/18-pool.png)、[19 调度记录](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/19-log.png) 和 [53A 排队](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/53A-model-queue.png)。在 [B02](17-scheduling.md) 既有模拟 Codex 池上补齐 V0.3 的交互。沿用当前模型集合，不读取外部配额。

## 操作与界面

1. 在设置的「Agent 与模型」查看每个模型的会话占用和可用状态，受限时看到预计恢复时间。只需选择参与模型和同时分配数。点击「调度记录」按最近时间查看所有自动分配，返回后保留未保存的设置。
2. 在「我的 Bot」选择自动轮询，再给出每行一个的任务标题。排队行显示等待原因，点击顶部「调度记录」仅看本 Bot 的自动任务。左列显示时间、任务与分配结果。右侧按顺序解释已满、受限、等待和分配，列出来源项目、模型、会话和独立工作区。返回不重置草稿、已选模型或任务列表阅读位置。窄窗口保留两列，列表和详情各自滚动。
3. 已有报告继续绑定原会话，手动固定的模型不改派。在运行中的请求不会因为配额通知而转投其他模型。没有可用模型时先排队，无弹框、不抢焦点。

## 软件设计和契约

自动分配和发送前预估共用纯函数。按上次命中的下一个模型起轮询，只在真正绑定会话后更新游标。模型受限到期时间由模拟提供方通知，保留较晚的有效时间。遇到仍在受限期或已有活跃会话的模型就检查下一项。池整体达到并发上限时等待释放。槽位释放、保存池设置或受限期满时重新判断。沿用 B02 已确认的单会话先于 Bot、同类按顺序分配的约定。

- Snapshot.pool.retryAt 为可选模型到 UTC 毫秒时间戳的映射。Mock 驱动得到模拟提供方通知后设置，工作台只显示状态。没有用户可填的 QPS 字段。窗口只设置一个到最近恢复时间的定时器，触发后经工作区串行提交，重新核对到期时间及队列。重启时未发队列仍须手动继续。
- Session.schedule 记录自动新会话，RelayTask.schedule 记录自动子任务。按会话或批次与行号定位，不以标题为键。保留提交时间、最近一次等待的原因和本次实际分配的检查顺序。已分配的记录不随负载改变。时间来自本地时钟，仅作展示。没有记录的历史任务不补造过程。
- 沿用 ArgusPort 命令和 SQLite v2 的扩展字段。分配记录和任务绑定在同一次保存中提交。参考样例为自动分配两个模型到三个标题，第三项先记录名额已满，之后保留等待原因和实际模型。

## 验收

只增加正常分配的主流程断言。在 Windows 用 WebView2 查看同一 Bot 三个任务的分配记录，验证回到对话仍有草稿，重开后快照一致。另用隔离的 Chromium 模拟提供方反馈，观察自动避开受限模型和到期后分配。真实配额、外部调用和 Git 工作树均未启用。

## 0.6.0.8 本地记录

- 前端干净安装后 15 项主流程测试、13 个事件回放、Go 存储主流程、go vet、基线静态核对及 Windows x64 构建通过。便携 ZIP 的 SHA-256 为 `ffa839d4a0b64cf2b45c9ec236471fb1653c8749e4c30082e30c60371c586cfe`。
- 在 frontend 目录运行 `npm run verify:preview -- --schedule`。同一 Bot 三项自动分析，两个占用名额，第三项等待。看[轮询记录](evidence/q07-browser/schedule-record.png)和[窄窗](evidence/q07-browser/schedule-compact.png)。返回时保留 Bot 草稿，重开后从设置查看同一份记录，退出后未保存的并发数仍在。
- 运行 `npm run verify:preview -- --limits` 在独立浏览器上下文加载[模拟受限时间](evidence/q07-browser/schedule-limited.png)。看到[原会话等待](evidence/q07-browser/schedule-waiting.png)，浏览器模拟时间推进 90 秒后，[分配至先恢复的候选](evidence/q07-browser/schedule-reassigned.png)。分配过程与最初的等待分开展示。此场景由验收驱动提供数据，正常客户端不会凭空制造限流事件。

## Windows 实拍和原型对照

[07d3600 的 Windows 工作流](https://github.com/tppioneer/Argus/actions/runs/50668038516)全部通过，已取回 98 张原生截图。WebView2 从 Bot 派发三项，查看[排队状态](evidence/q07-windows/schedule-queued.png)，核对第三项的名额释放与最终模型，再核对[窄窗](evidence/q07-windows/schedule-compact.png)和[重开恢复](evidence/q07-windows/schedule-restored.png)。返回时主控草稿保留，设置的未保存值保留，重开后的 SQLite 业务快照一致。独立 Edge 页面另行演练模型受限和恢复。安装升级与卸载保留通过。

| 19 原型 | 0.6.0.8 Windows 实拍 |
| --- | --- |
| ![调度记录原型](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/19-log.png?raw=true) | ![投递明细](evidence/q07-windows/schedule-record.png) |

本版以双栏对话框呈现，保留原页面并沿用现有 Codex 模拟模型。原型的独立整页、多提供商模型和实际限流仍待后续实现。

## Q19 后续

[OpenCode 自动轮询](42-agent-pools.md)加入第二个模拟池。调度记录、分配详情和负载预估区分两个 Agent。模型限流的时间由隔离浏览器样例提供，没有接入外部服务。
