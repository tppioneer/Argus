# R02 · 本机 Agent 自动检测与能力适配

从 Windows 0.6.0.35 起，沿用本机 Codex。Argus 不再限定单个 CLI 版本，也不会安装、更新或替换它。[OpenSpec](../openspec/changes/detect-agent-capabilities/design.md) · [验收条件](../openspec/changes/detect-agent-capabilities/specs/agent-capabilities/spec.md) · [原线程及队列设计](59-codex-live.md)

## 使用

从 0.6.0.89 起，五款 Agent 的选择规则见 [AG-13](109-agent-selection.md)。

- 在「设置 → Agent 与模型 → 本机 Agent」查看检测结果。版本、来源、路径与对话能力来自实际程序。点击「重新检测」可强制刷新。点击「查看安装位置」打开 Windows 安装目录。下方仍为模拟工作区设置。
- 点击标题栏「使用 Codex」进入真实对话。多份安装会为新会话自动选用首个兼容项，请先核对程序路径与默认目录。已有会话固定原生程序路径，升级后在该路径重新探测。运行中的连接保留原能力，断开并恢复后使用新版本。
- 「支持只读对话」说明程序声明了主流程需要的协议。检测不会访问在线模型。在本机终端使用 `codex login status` 核对登录。模型、账号、只读权限和线程身份由连接实际确认。输入可能消耗模型额度。窗口底部的「查看能力」显示该连接的能力。
- 缺少增量时等待完整回复，缺少引导时继续使用本地队列。没有安全恢复能力时仍可回看本地消息。不代答问题，不执行聊天命令，不自动更换 Agent 或重发消息。

## 软件与接口

[Go 接口](../internal/agent/capabilities.go)定义 Adapter、Installation、Features 与 Catalog。注册适配器时实现 ID、Discover 和 Inspect。Catalog 只接受适配器枚举出的原生程序，安装按主机路径和文件身份、修改时间与大小缓存。启动仅发现路径，进入对应页面按需检查该通道的全部候选，固定会话只检查原路径，窗口回到前台、重新检测和建立连接时重新核对。临时协议目录在探测结束后删除。检测不启动常驻服务，不触发对话，不保存凭据。

[前端契约](../frontend/src/client/capabilities.ts)与[通用卡片](../frontend/src/ui/AgentCapabilities.tsx)消费同一描述，界面不判断 CLI 版本号。Codex、OpenCode、DSH、Antigravity、ZCode 复用发现与能力接口，分别适配真实会话传输。SQLite 不新增表，live_sessions 的可选 Installation 保存连接快照。旧数据在主动恢复时重新检测。

| Wails 方法 | 约束与结果 |
| --- | --- |
| DiscoverAgents() | 返回当前候选，含 Agent 标识、Path、Source、Transport |
| ScanAgent(id, pinned, force) | 返回按兼容性和来源优先级排列的候选，pinned 非空时仅核验原路径 |
| InspectAgent(id, path, force) | 再次枚举并匹配，返回 Version、Features、DeclaresQuestions 和 Reason |
| RevealAgent(id, path) | 仅对当前候选打开所在文件夹 |
| Snapshot、ReadEvents | 连接更新时返回所属会话的实际能力 |
| Dispatch | 发送和恢复前核对程序，操作时再核对引导、中断和原轮次 |

## 能力判定

[Codex 适配器](../internal/live/inspect.go)用 --version 和 app-server generate-json-schema 读取原生声明，优先获取含实验接口的协议。CLI 与 App Server 握手版本互相核对。保留程序环境、原线程与提供方核对，要求只读沙箱、禁用沙箱网络和执行环境，保持审批和 MCP 限制。0.6.0.36 起还核对配置读取、线程覆盖与清单分页能力，详见 [R03](61-codex-mcp-isolation.md)。缺少必要条件或无法确认协议时禁止投递。

| 能力 | 判定 |
| --- | --- |
| 文本与本地排队 | 账号、建线程、输入标识、原生完成事件及只读参数 |
| 流式显示 | item/agentMessage/delta 的线程、轮次、条目和增量 |
| 同轮引导 | turn/steer 及 expectedTurnId、clientUserMessageId 等必要字段 |
| 停止 | turn/interrupt 的线程和轮次 |
| 续聊与分页 | thread/read、thread/resume 及恢复权限字段，按 thread/turns/list 与游标字段决定是否分页 |
| 提问 | 分开记录 CLI 是否声明提问、当前客户端是否允许回答。本次仍不开放作答 |

若已声明的方法返回 JSON-RPC 方法不存在，收窄该连接和同一安装的缓存。引导未受理时不改投新一轮。分页读取不可用时仅重读原线程完整历史。手动刷新可重新读取声明，已有进程不受影响。无版本兼容区间承诺。

## 本地验证

Linux 临时目录使用官方原生程序 0.172.0-alpha.2、0.172.0、0.179.0。三份程序均在无版本替换的情况下完成检测、双进程流式会话、排队、同轮引导、重开与续聊、中断和手工继续。模型侧为固定回环 Responses 服务。前端 32 项主流程、13 项事件回放、39 份冻结参考、Go 主流程和 Windows 编译检查通过。只运行主流程，未构造缺失能力、协议错误或护栏测试。在线模型成功回复不在本次记录中。

## Windows 验收

[762eeb2 的 Windows 工作流](https://github.com/tppioneer/Argus/actions/runs/50787497618)分别使用官方 x64 npm 平台包，启动前核对 SHA-512。两组在独立临时环境使用相同的 Go 与 React 代码，完成本机检测、设置中心重新检测、双进程与实际 WebView2 对话。检测期间模型请求数为零。新会话流式显示并接收引导，队列自动开始下一轮，共 3 次测试服务请求。重开与恢复后仍为 3 次，明确续聊后为 4 次。

| Codex CLI | Go 与 WebView2 | 截图 ZIP 的 SHA-256 |
| --- | --- | --- |
| [0.172.0](https://github.com/tppioneer/Argus/actions/runs/50787497618/job/156729154974) | [通过，6 张](https://github.com/tppioneer/Argus/actions/runs/50787497618/artifacts/17431564705) | `1fbd71a9def385dcdf1c66d8ecac61e05069b6f5d68cefd5023638aa48f309b1` |
| [0.179.0](https://github.com/tppioneer/Argus/actions/runs/50787497618/job/156729155347) | [通过，6 张](https://github.com/tppioneer/Argus/actions/runs/50787497618/artifacts/17431262650) | `070e0bf8ac53e4a2c893b231e11dd03a1f58ca1a91fce887d891b34422540889` |

截图中的 Agent 进程与连接均为真实 Windows 程序，回复由固定的本地测试服务提供。两个版本均声明了本阶段使用的主要能力。未将未演练的降级路径或在线账号状态计为实测。Linux 三版的主流程另通过 Go 竞态检测。[安装包与校验值](21-windows-release.md)。

| 操作 | 0.172.0 | 0.179.0 |
| --- | --- | --- |
| 设置检测 | ![172 设置](evidence/r02-windows/172-settings.png) | ![179 设置](evidence/r02-windows/179-settings.png) |
| 新建 | ![172 新建](evidence/r02-windows/172-start.png) | ![179 新建](evidence/r02-windows/179-start.png) |
| 连接能力 | ![172 能力](evidence/r02-windows/172-negotiated.png) | ![179 能力](evidence/r02-windows/179-negotiated.png) |
| 流式回复 | ![172 流式](evidence/r02-windows/172-stream.png) | ![179 流式](evidence/r02-windows/179-stream.png) |
| 排队 | ![172 排队](evidence/r02-windows/172-queued.png) | ![179 排队](evidence/r02-windows/179-queued.png) |
| 续聊 | ![172 续聊](evidence/r02-windows/172-resume.png) | ![179 续聊](evidence/r02-windows/179-resume.png) |
