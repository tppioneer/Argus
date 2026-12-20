# Go 适配与数据设计

## Context

当前工作台由 React 调用 ArgusPort。openWorkspace 在前端复制 Mock 状态，调用本地服务写入 SQLite 后才发布。Windows 主程序只绑定 LocalData。真实版本需要明确的外部进程所有者、稳定的消息标识和对账流程。相关源码入口为 [Windows 启动](https://github.com/tppioneer/Argus/blob/ac760f04a50a6bb5add5bc0961d5ef9c20e37a6d/main_windows.go)、[前端装配](https://github.com/tppioneer/Argus/blob/ac760f04a50a6bb5add5bc0961d5ef9c20e37a6d/frontend/src/main.tsx) 和 [契约](https://github.com/tppioneer/Argus/blob/ac760f04a50a6bb5add5bc0961d5ef9c20e37a6d/frontend/src/contracts/argus.ts)。

## Goals / Non-Goals

第一条真实路径为选定受信任的 Windows Codex 安装与只读项目，启动会话、接收增量、排队、引导、答题、中断和查回历史。真实改仓、命令执行、账号托管、第二个 Agent留给独立评审。普通会话不强制模型每轮都提问。

## Decisions

### 1. React 管展示，Go 管执行和状态

| 层 | 建议职责 | 交互 |
| --- | --- | --- |
| React / TypeScript | 聊天内容、草稿、选择与可用操作 | 保留 snapshot、dispatch、subscribe。实时数据经单独的 Wails 端口注入，页面不解析 Codex 原始帧 |
| Wails v3 服务 | 提供 Snapshot、Dispatch、ReadEvents。向前端提示最新 seq | 先订阅再读快照。事件只是唤醒提示，前端按游标补读，出现缺口重读快照 |
| Go 会话协调器 | 每个会话单独处理命令与状态迁移，持久化后发送通知 | 所有入口共用一个决定记录。等用户的过程中不持有数据库事务或全局锁 |
| Go Codex 适配器 | 进程、握手、请求归属、事件映射、能力清单、断线核对 | 只接收预定义的业务意图，不暴露任意 RPC 或 shell 调用 |
| SQLite | 真实会话、操作日志、投影、待决定请求、队列 | 独立 live 表，复用现有数据库目录与单写入者 |

计划复用 Go 标准库 os/exec、encoding/json、bufio、context 以及现有 Wails、modernc.org/sqlite。根据 Windows Job Object 需要评估将 x/sys/windows 从间接依赖提升为直接依赖。无需嵌入 TypeScript 服务或移植 Effect 框架。

### 2. 每个活跃会话独占一个 App Server 进程

Go 按 sessionId 管理进程。即使项目、账号和模型完全相同，两个活跃会话也各自使用独立的进程、标准输入输出管道和请求记录。进程数量随活跃会话数增加。

| 操作 | 宿主行为 |
| --- | --- |
| 查看本地历史、编辑草稿 | 只读本地数据，不启动进程 |
| 首次发送 | 启动该会话专属的 codex.exe app-server，握手后用 thread/start 建立原生线程 |
| 继续对话 | 已有进程沿用原连接。进程已退出时按需启动新进程，核对项目、配置身份和 threadId 后用 thread/resume 续接 |
| 切换会话、等待用户回答 | 保留原进程和请求归属。后台任务继续运行，待答问题留在来源会话 |
| 停止当前轮次 | 仅向该进程发送 turn/interrupt，等待对应轮次结束。保留会话连接 |
| 结束会话、退出 Argus | 保存状态并回收对应的自有进程树。退出 Argus 时逐个关闭，重开只恢复记录 |

宿主核实原生可执行文件路径，按 argv 传参，不把用户文本拼入 shell 命令。每个进程独立串行写入、逐行读取 stdout 并排空 stderr。按 initialize 请求、成功响应、initialized 通知完成握手。进程重启时更新连接代次，旧请求句柄失效。进程异常只暂停所属会话的投递，其他会话继续运行。

### 3. 明确消息送达阶段

1. 先为用户动作分配 commandId 和 clientMessageId，事务写入发送意图。关联表就绪后才写入管道。正式发送调用 turn/start，追加引导调用 turn/steer，并带 expectedTurnId。
2. 可能先收到 turn/started 或 item/started。按连接代次、threadId、turnId 和 clientId 认领回显。响应返回的 turnId 更新同一条操作。只有关联确定才能合并乐观消息。
3. item/agentMessage/delta 按 thread、turn、item 三个 ID 顺序追加。应用内部 seq 由 Go 入库分配，不假设上游有可重放的 seq。只合并连续同一消息的文本，在工具、决定和完成前刷新。item/completed 带完整正文时用最终正文校正，避免拼接两次。
4. 运行时 Enter 默认排队，明确选择立即引导才写入当前轮。排队项转引导时原位标记投递中，确认后才移出。确认拒收可恢复原项，结果未知进入待核实。禁止悄悄变成一条新任务。
5. 停止调用 turn/interrupt，等待匹配的 turn/completed。只有 completed 且无未决和未确认动作才允许认领队首。interrupted、failed、断线和重启均暂停。重试使用新的 commandId，保留原轮次和已有输出。

| 用户所见 | 已有证据 | 允许动作 |
| --- | --- | --- |
| 已排队 | 本机事务已提交，尚未认领 | 移除或转引导 |
| 发送中 | 已认领，正在写入 | 不重复投递 |
| 已受理 | 原生 RPC 成功返回 | 等待用户消息回显或历史核对 |
| 已记录 | 原生用户消息与本次请求关联成功 | 显示在原会话，不宣称模型已遵循全部指示 |
| 待核实 | 可能已写出而终态不清 | 查询原线程，保留草稿和人工复核入口 |

### 4. 请求方向决定确认动作

| 产品动作 | 真实协议 | 注意事项 |
| --- | --- | --- |
| 新建 / 查看 / 继续 | thread/start、thread/read 或 thread/turns/list、thread/resume | 查询不触发执行。原生 ID 必须与配置和项目绑定 |
| 发消息 / 引导 | turn/start、turn/steer | 先注册回显。旧版不支持引导时仅开放排队 |
| 回答问题 | 对 item/tool/requestUserInput 的 RPC ID 回 result | 使用原生 question.id 和选项实际值。多题一次答齐，isBlocking 决定是否阻塞 |
| 允许或拒绝命令 | 对 item/commandExecution/requestApproval 回一次决定 | 首个只读版本不提供实际执行。后续按原请求允许的决策枚举、目录和完整命令核验 |
| 批准 Argus 报告 | 应用内对报告版本和基线做决定 | 不存在可直接套用的 Argus decideProposal 协议方法。后续由宿主核对租约后在原线程另起修复轮 |

首个版本支持普通非秘密单选。多个问题保留完整映射后才允许一次回复。无选项、自由输入、秘密输入及其他未支持的表单须显式提示不支持，通过该方法允许的拒绝、取消或停止退出，不能自动选推荐项。非阻塞问题不占用会话运行锁。请求通过 serverRequest/resolved 或原会话的确认证据关闭。恢复时只接受新连接重新确认有效的请求，历史展示不携带可用回答句柄。

以下为协议形态示例，ID 为演示值。提问用外层 RPC ID 关联响应，内层键为题目 ID。

```json
{"id":31,"method":"turn/steer","params":{"threadId":"th1","expectedTurnId":"t7","clientUserMessageId":"m9","input":[{"type":"text","text":"先查超时","text_elements":[]}]}}
{"id":31,"result":{"turnId":"t7"}}
{"method":"item/agentMessage/delta","params":{"threadId":"th1","turnId":"t7","itemId":"a2","delta":"正在检查回调。"}}
{"id":"ask7","method":"item/tool/requestUserInput","params":{"threadId":"th1","turnId":"t7","itemId":"i3","questions":[{"id":"account","header":"账号处理","question":"如何处理同邮箱？","isOther":false,"isSecret":false,"options":[{"label":"先验证","description":"验证后关联"},{"label":"分开","description":"独立创建"}]}],"isBlocking":true,"autoResolutionMs":null}}
{"id":"ask7","result":{"answers":{"account":{"answers":["先验证"]}}}}
```

### 5. SQLite 增量与断线恢复

| 拟增表 | 关联键及用途 |
| --- | --- |
| live_sessions | session_id 主键，provider、profile_id、native_thread_id 联合唯一，记录 project_id、model_id、连接代次和最后状态 |
| live_turns / live_items | session_id、native_turn_id 组合定位轮次，附加 native_item_id 定位消息和工具项，记录 client_message_id 与终态 |
| live_operations | command_id 唯一，记录输入摘要、动作、目标、状态和回执。相同命令取原回执，未确认写入不得自动再投 |
| live_queue | item_id 主键，session_id 与 position 联合唯一，记录正文、暂停原因、关联操作及认领状态 |
| live_requests | request_key 主键，关联原线程、轮次、item、请求种类、修订、连接代次和带类型的 RPC ID。保存审计状态，不恢复旧的可写句柄 |
| live_events | seq 全局单调，记录业务事件与关联 ID。更新实体、写事件和更新游标在同一事务，保留可补读窗口 |

现有 mock_sessions 等表原样保留。真实数据在用户目录 .argus/db 下通过新迁移增量写入。日志只记标识、耗时及错误摘要，禁止记录令牌、完整提示词、原始帧或密钥。数据库不能与外部进程形成单个原子事务，因此不承诺端到端恰好一次。

启动先读 SQLite 展示历史，暂停队列，核对原线程最新状态及缺失项目。若上一动作可能写出，比较回显和原生历史。无法核对时维持待核实。恢复连接绝不隐式发送用户消息、引导、批准或命令。

## Risks / Trade-offs

- 首个真实里程碑必须验证 Windows 实际版本、只读权限、模型是否发起问题以及中断后的线程可恢复性。不能验证只读约束时不启动仓库任务。
- 使用全局 seq 能沿用现有同步器，但原生粒度更细。先按消息合并增量后提交，再按测量结果调整刷新频率和历史分页。
- T09 的 answer.replyOnly 是演示选项。真实适配器只回复题目，后续消息由原生会话生成。报告生成使用单独的产品意图，由宿主核对，不能通过检测 Markdown 文件名推断授权。
- 真实凭据由本机 Codex 环境管理。禁止把模拟连接状态当作已登录。用户取消接入可回到独立 Mock 工作区，失败时不得无提示切换数据源。

## Migration Plan

先用获准的 Windows 实机和只读样例确定版本矩阵，记录脱敏协议样例。再实现 Go 传输、身份映射、SQLite 增量和 Wails 端口，最后接入问答、引导和恢复。回退时关闭真实入口，保留独立数据，不将真实记录导入 Mock。

## Open Questions

- 目标企业电脑实际安装的是哪个 CLI 版本和分发方式，能否可靠获得原生二进制与只读环境？
- 当真实模型返回多题或秘密输入时，首版需支持哪些表单？未完成确认前，先只开放已验证的非秘密选择题。
