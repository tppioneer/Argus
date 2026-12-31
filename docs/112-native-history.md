# 外部原生会话接入方案

**HIST-01 更新**　真实工作区通过「更多会话操作 → 解除关联」确认隐藏会话。要恢复以前解除的关联，进入「归档与回收 → 已解除关联」，找到原项目下的会话，点击「恢复关联」。核对成功后可点击「查看会话」。原端暂不可用时，请先检查原安装、账号和项目目录，再重试。此入口只恢复曾解除的关联，不处理已移除的记录或工作台成员。

[AG-25 至 AG-27 模型切换](115-session-models.md) 已更新原会话选模方式，以下各工单的固定模型描述保留为当时的验收记录。

**Argus Windows · 实施设计**　基于 main 78ed613（0.6.0.101）

> 外部创建的会话只建立一次关联。用户在 Argus 发出的下一条消息，应写回同一个原生会话，原客户端重新打开后也能看到。

## 五款 Agent 的结论

| Agent | 发现与回看 | 延续原上下文 |
|:--|:--|:--|
| Codex | 可列出、可读原轮次 | 已验证，优先实施 |
| OpenCode | 可列出、加载时回放 | 已验证，第二批 |
| DeepSeek Harness | 可列出，ACP 不回放 | 已验证，需补历史读取 |
| ZCode | 可列出，恢复后取快照 | 已验证独立 CLI |
| Antigravity CLI | 声明支持，列出需登录 | 待账号实测 |

## 如何理解“已验证”

使用真实 Agent 进程、临时目录、虚拟凭据与本机回环模型。第一进程在 Argus 之外创建记录并完成一轮，第二进程只给出新问题。检查模型实际收到上一轮用户文字和助手答复，排除仅在界面展示旧消息的假象。

前四款均通过上述上下文检查。Codex、OpenCode、ZCode 又从外部读回了两轮。DSH 重新列出同一 ID，但未验证原客户端的完整回看。以上为 Linux 协议实验，Windows 产品与真实账号仍需验收。

---

# 用户如何接入与续聊

## 1　只在用户选定的范围发现

「设置 → Agent 与模型 → 对应 Agent → 历史会话」提供「当前项目」「全部已添加项目」。默认不扫描。用户点击「查找会话」后，显示来源配置、项目、标题或短 ID、最近活动和可用能力。首次只取必要信息，不创建线程、不发模型消息。

## 2　导入只建立关联

勾选后选择「关联所选会话」。按项目混排，默认折叠在「历史会话」，行首显示 Agent 图标。允许放到项目列表或置顶。Argus 创建的会话不会因关闭、重启或时间久而变成外部来源。切换显示位置不改变工作目录。

## 3　打开先看，发送才续

打开优先显示本地缓存，按需读取原生消息。若读取必须激活原会话，先说明并提供「连接原会话」。输入保留为草稿。首次发送前重新核对身份、工作区、权限和最新一轮，正常情况下按 Enter 即可发送。

## 4　只在需要选择时打断

- 对方正在执行时，保留草稿，提供「重新核对」。不抢占、不终止外部进程。
- 对方刚追加了消息时，补齐内容并提示阅读。草稿尚未发送，由用户决定是否继续。
- 仅支持续聊时标明「可续聊，较早消息未展示」。只有读取能力时明确只读。
- 「移除关联」只取消 Argus 展示。归档与恢复继续走独立确认流程，不自动影响外部记录。

---

# Codex 与 OpenCode

## Codex　优先复用现有 App Server

1. 以选定安装和原 CODEX_HOME 启动独立进程，核对账号。调用 thread/list 获取分页结果，在支持时使用 currentAccountOnly。默认只展示交互会话，区分 CLI、VS Code、App Server 和子线程。
2. 通过 thread/read 或 thread/turns/list 分页回看。恢复时仅向 thread/resume 传原 threadId 及必要的执行限制，省略 history 和 path，避免覆盖 ID 语义。
3. 返回线程 ID 必须一致。核对工作目录、提供方、未结束轮次和有效权限，之后调用 turn/start。对原生回读做增量合并。
4. 账号筛选对旧记录及 API Key 登录有局限。配置变化时重新确认来源。旧版 JSONL 可用于定位候选和本地查看，不能凭文件名直接续聊。

**实验**　0.179.0 由 codex exec 创建持久线程，显式查询 exec 来源。第二进程恢复并发送，第三进程读回同一 ID 的两轮。尚需 Windows CLI 和 VS Code 来源验收。

## OpenCode　两个入口共享一个身份

优先使用 ACP 的 session/list。session/load 会附着会话并回放，监听器必须在请求之前注册。session/resume 适合已缓存记录的续接，不能假定会回放。通过 session/prompt 追加新输入。能使用只读导出时，预览可先读导出结果。

**实验**　1.19.6 从 opencode run 创建，跨进程用 ACP 列出并加载。第二轮完成后，用独立 opencode export 读取同一 ID，包含两次输入。CLI 和 ACP 只有确认属于同一存储时才去重。

---

# DSH、ZCode 与 Antigravity

## DeepSeek Harness　先分清两条通道

@deepseek-ai/dsh 0.3.0-rc.4 的 ACP 在相同 DSH_HOME 和原 cwd 下，session/list 返回可恢复的根会话 ID 和目录。session/resume 恢复上下文，不重播历史。实测两进程间保持了首轮问答，重新列出同一 ID。

若用户已有可授权的原生 Host，可评估 Session Controller 的 events 分页与 follow 增量读取。它们属于 Host 接口，并非 ACP 方法。先验证地址、授权与 ID 映射。未具备时只展示新消息和能力说明，不解析私有压缩日志。仍需验证常用交互客户端和 ACP 配置是否共享会话库。

## ZCode　按工作区身份恢复

[ZC-02 至 ZC-07](137-zcode-desktop.md) 已为桌面版增加独立发现和只读索引路径，使用原生会话 ID 续聊。下文记录独立 CLI 的实现。

上游源码构建的 4.2.0 独立 CLI 使用 ZCode Protocol。session/list 按工作区发现，session/resume 后校验 sessionId、工作区和权限，读取快照并从本次 eventSeq 开始 session/subscribe，之后 session/send。session/read 不能视为通用的冷历史读取接口。

实测新进程列出、恢复并读回两轮。重启后的事件序号可能重新计算。桌面任务 ID 和独立 CLI 的会话 ID 需另行核验，不能直接互换。

## Antigravity CLI　保留账号验证门槛

官方 1.6.1 在 ACP 握手中提供 list、load 和 resume。未登录时 session/list 返回 Authentication required。需在用户选择的原配置与账号下验证列表、回放、追加和原端重开。现有 argus-acp 是专用配置，不能假定能看见默认配置的记录。登录只通过官方渠道完成。

---

# 宿主架构与存储契约

## Go 负责身份校验，前端只持有关联 ID

沿用独立子进程、现有 Agent 探测和消息队列。新增统一的外部会话适配接口。能力按程序、版本、配置与本次握手判定，不用固定版本开关。

| 操作 | 输入与责任 |
|:--|:--|
| Discover | 来源引用、项目范围、游标 → 候选摘要 |
| ReadHistory | 会话引用、游标 → 消息页及覆盖范围 |
| Attach | 绑定 ID → 已核对的原会话及实际权限 |
| Send | 复用现有发送、排队、停止和流式事件 |
| Refresh | 核对原生最新状态、增量回读及去重 |
| Detach | 断开本进程或移除本地关联，不删原记录 |

## SQLite 最小增量设计

- 保留 live_sessions 与 live_items。明确 origin 为 Argus 创建或外部创建。只读、可续聊和展示位置分别记录。
- 新增 native_bindings，保存本地会话 ID、产品、来源配置指纹、原生 ID、原始工作区身份、已核对账号和读取游标。配置指纹代表存储命名空间，不含令牌或登录凭据。对产品、命名空间、原生 ID 建唯一约束。
- 同一 OpenCode 存储的 CLI 和 ACP 共享绑定。账号是访问校验条件，不以显示名称、标题或 CLI 路径认定相同会话。
- 消息优先按原生轮次与消息 ID 对齐。没有稳定 ID 时按快照顺序和前缀校验重建展示，保留重复输入。事件游标与运行时实例绑定。

---

# 迁移与并发控制

## 旧 Codex 导入记录如何升级

当前导入把 Profile 设为 local-index，Imported 同时触发前后端只读限制。直接移除限制会让未核实的副本进入发送路径。建议按以下顺序迁移。

1. 首次升级继续只读，不自动连接。用户打开旧记录时按原 ID 在所选配置中查询，再核对工作目录、提供方、账号及可比对的历史片段。
2. 匹配成功后在事务中建立绑定，用原生消息标识重建展示索引，保留本地会话 ID、草稿、置顶和展示位置。关联已有 Argus 会话时复用该记录，避免侧栏重复。
3. 不能唯一确认时保留原记录和草稿。不得以标题或相似文本自动绑定。新旧唯一索引迁移须保留已有自建会话约束。

## 谁可以向原线程写入

同一绑定在 Argus 内只允许一个写入者。跨进程优先使用原生占用或租约机制。若原生协议不提供强互斥，Argus 本地锁不能阻止外部客户端同时发送。此时仅承诺串行交接，发送前刷新，检测到冲突即等待。

发送前持久化本次操作 ID。连接中断且回执不明时先读回，避免自动补发。重启、恢复、切换配置都不重放队列。恢复后只传本次新输入，不拼接旧消息、不新建替代线程。

## 原权限仍是约束

区分原生存储位置、真实项目路径和进程临时目录。只在会话级别绑定已授权来源，不修改全局配置。必须能维持 Argus 既有执行限制，不自动继承外部工具许可。权限无法核对时仅开放可安全读取的内容。

---

# 开发顺序与验收依据

## 建议分期

| 工单 | 交付与放行条件 |
|:--|:--|
| AG-18 | 统一能力、关联表与旧记录迁移，Mock 共用界面 |
| AG-19 | Codex 原 ID 接续，优先验收现有只读副本升级 |
| AG-20 | OpenCode 跨 CLI 与 ACP 续聊，历史不重复 |
| AG-21 | ZCode 独立 CLI 续聊，验证桌面身份映射 |
| AG-22 | DSH 续聊与历史分页分开验收 |
| AG-23 | Antigravity 真实登录验证，按实测开放能力 |

原生续聊随每款 Agent 一起交付。双端归档另按真实协议能力推进，沿用已有 Codex 实现。没有账号或无法验证的通道单独标记，不阻塞其他 Agent。

## Windows 主流程

外部客户端先发一轮 → Argus 发现并关联 → 原 ID 继续第二轮 → 关闭 Argus → 原客户端重新打开看到两轮 → 原端追加第三轮 → Argus 刷新后只新增一次。核对账号、目录、原生 ID、消息顺序与请求次数。对不能回放的通道单列“可续聊”，不宣称完整导入。

## 可追溯来源

- [Argus 导入与本地索引](https://github.com/tppioneer/Argus/blob/78ed6139dbc9e2718958dc793c5652d10b1ecc78/internal/live/history.go#L102) · [发送限制](https://github.com/tppioneer/Argus/blob/78ed6139dbc9e2718958dc793c5652d10b1ecc78/internal/live/engine.go#L87) · [ACP 通道](https://github.com/tppioneer/Argus/blob/78ed6139dbc9e2718958dc793c5652d10b1ecc78/internal/live/adapter_turn.go#L212)
- [OpenAI Codex App Server](https://github.com/openai/codex/blob/rust-v0.179.0/codex-rs/app-server/README.md) · [OpenCode ACP 实现](https://github.com/anomalyco/opencode/blob/8e3d88a87c70e083754ea1a87e2900adc4bb4eb7/packages/cli/src/acp/service.ts#L174)
- [DeepSeek Harness ACP](https://github.com/deepseek-ai/deepseek-harness/blob/9e7a0955611d0ce6ad198b8b750cbb90ee1d120b/packages/acp/acp/README.md#L61) · [DSH Host 历史接口](https://github.com/deepseek-ai/deepseek-harness/blob/9e7a0955611d0ce6ad198b8b750cbb90ee1d120b/packages/api/session-controller/README.md#L43)
- [ZCode 会话服务](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/apps/zcode-cli/packages/bootstrap/src/zcode-protocol/server-operations.ts#L1881) · [Google Antigravity ACP](https://antigravity.google/docs/cli/acp/)

## 交付记录

示例：DiscoverNative("codex", installedPath, projectID) → [{Token, Project, Title, Updated, Coverage}]，LinkNative(Token) → localID。Coverage 取 full（可读文本）或 partial（仅已知消息）。会话 Namespace 为来源摘要，Detached 表示已解除。设置中的关联即时生效，Mock 只演示选择，不访问本机。

### AG-18 · 0.6.0.102

统一原生历史关联与 SQLite 迁移。新增原生身份约束，主流程覆盖关联、解除、重开和追加回放。UI 共用候选选择组件，通道随下一批逐项启用。

### AG-19 · 0.6.0.103

Codex 原线程续聊及只读索引升级。通过 npm run verify 与 Go 主流程。Linux 临时 CODEX_HOME、0.179.0 与回环模型实测 codex exec 创建首轮，旧索引导入后经 Go 接口原地关联，发送并刷新，独立进程读回同 ID 两轮。已核对模型实际收到上一轮问答。账号隔离仍取决于原生接口，Windows 实机待验。

### AG-20 · 0.6.0.104

OpenCode 原生会话跨 CLI 与 ACP 续聊。通过前端与 Go 主流程。Linux 1.19.6 通过 Go 接口加载、续聊、刷新，独立 export 读回两轮，回环模型收到首轮问答。ACP 可能返回隔离环境默认模型，使用原生 export 核对提供方与型号。要求该模型在受限进程可用，不加载外部插件或自定义脚本。Windows 回归在焦点恢复和图片重绘后再读取，保留原断言。

### AG-21 · 0.6.0.105

ZCode 独立 CLI 工作区快照与原生续聊。前端 verify 与 Go 主流程通过。Linux 官方源码构建 4.2.0、临时 ZCODE_DATA_BASE_DIR 与回环模型实测，外部创建 → Argus 关联、续聊、刷新 → 独立进程读回同一 ID 和两轮内容。仅恢复 guarded 权限的空闲交互会话，过滤 model-only 记录。按项目最多列出 10000 条；桌面专属任务映射尚未实测。

### AG-22 · 0.6.0.106

DeepSeek Harness 原 ID 恢复与回放范围提示。前端 verify 与 Go 主流程通过。Linux 0.3.0-rc.4 外部 ACP 创建，Go 关联后回环请求携带首轮问答，结束后原端重新列出同一 ID。通过原 DSH_HOME 和固定工作目录接入，禁用工具的补丁保留在 Argus，沿用既有 Flash 模型。当前官方 ACP 不回放旧消息，只显示关联后收集的内容。Host 历史分页需另有已授权的 Session Controller，不直接解析私有日志。

### 原端交接说明

- 选择「查找会话」后，已在 Argus 创建或已经关联的原生记录不重复展示。已有 Codex 只读索引仍列为候选。重新关联可恢复解除前的本地记录。候选令牌仅对本次发现有效。
- 前端只传宿主探测过的安装和项目 ID。读取、关联、刷新或恢复期间不发送模型消息。对已关联的离线会话，按 Enter 会先核对历史再接回原 ID。原端新增内容或切换模型时保留草稿，请先核对再发送。
- 当前版本仅支持串行交接。请先停止原客户端的操作，再在 Argus 中继续。切回原端前请先断开连接。刷新只补充能核对的消息，无法核对的历史不覆盖。第三方客户端不共享全局锁。历史正文以可见文本为主，未还原原客户端全部附件与工具卡片。
- 账号核验能力依赖协议，Codex 在可用时传 currentAccountOnly，并复用 account/read。其他通道使用本机原生登录和当前存储命名空间，不能证明账号未切换。变更本机登录后需重新确认来源。不要同时在不同账号中复用共享存储。
- 五款 Agent 都需要在 Windows 真实账号环境完成上文的原端三轮交接验收。Linux 回环与协议样例不能替代这一步。

### AG-23 · 0.6.0.107

Antigravity 默认会话库与独立只读设置。使用 agy acp --login 的原生登录，在默认 antigravity-cli 会话库下使用独立 argus-history/settings.json，不覆盖原设置。要求支持 --cli_dir_name、沙箱与关闭默认自定义项。无法确认共享扩展时不开放。官方 1.6.1 在 Linux 临时目录确认了独立设置路径、原生库位置和 ACP 握手，未登录时列表要求认证。查询、回放、同 ID 续聊由 ACP 模拟进程通过 Go 服务验证，尚未完成真实账号验收。
