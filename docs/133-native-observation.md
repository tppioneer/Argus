# WB-06 至 WB-10 · 工作台原端观测

沿用 [状态设计](130-session-observation.md) 和 [台面列表](132-board-gallery.md)。本增量收紧原生观测范围。工作台只读原端执行证据。不会打开原对话、接管答复、启动替代服务或凭活跃时间推断完成。

## 操作与授权

全部台面 → 原端观测。先同步项目并将原生会话关联台面。每个授权对应一个项目、同一安装/资料库/来源和该来源中已关联的会话。多个台面共享。用户仅填写自己已确认的本机服务端口，显式启动。口令只在本进程使用。只连接 127.0.0.1，不扫描、不经代理、不跟随重定向。仅向受信任的原进程提供口令，服务凭据自身可能拥有写权限。停止、来源失效或退出撤销观察。重新开启以新快照或新通知为准。

| 工单 | 执行端与授权 | 只读证据及限制 |
|---|---|---|
| WB-06 | OpenCode 原 HTTP 服务，可填 opencode 用户密码 | SSE 触发重读同目录列表、status、question、permission，定时校正。待决优先于 busy/retry。原生 run JSON、ACP 不能借另一实例推断状态。 |
| WB-07 | Codex 已有 App Server 的本机 WS | initialize 后 thread/list 定时投影，仅同 cwd 与线程。activeFlags 区分用户输入和批准。CLI、IDE、桌面未暴露同一服务时仅索引。保留本端独立进程。 |
| WB-08 | DSH Web 原 Host 的一次连接令牌 | connect interactions=none 交换内存 Cookie，只取 session/list 的驻留和运行标记。不 follow 全文，不激活冷会话，不能据此判断 ACP 问题。 |
| WB-09a | Antigravity 原 CLI 项目级 Hook | 手工合并 .agents/hooks.json，按 conversationId 和工作目录取近期执行与停止信号。不改全局设置，不借 Argus 专用 ACP 读取另一个实例。 |
| WB-09b | ZCode 原客户端用户/项目配置 Hook | 手工合并 hooks.events 并按原端要求确认信任。按 session_id、cwd 接收执行与 Stop。不订阅或恢复驻留线程，不修改投递方式。 |
| WB-10 | 独立记录实际运行、协议、模拟及待实机验证范围 | 见文末验收记录。 |

Hook 使用安装好的 Argus.exe，复制的片段须与既有配置合并，用户自行移除。进程仅提取事件类型及匹配身份，不保存请求、回答和工具参数。仅新鲜、已授权的信号影响台面。近期活动不等同连续在线，停止不代表成功。首次开启前的通知不回放。未启用或无证据时显示仅索引与同步时刻。外部待决只引导回原端，没有本地批准按钮。当前本端执行和请求保留优先权。

## 契约和生命周期

真实客户端调用 ObservationSources() 得到 Token、Project、Directory、Agent、Label、Count、Enabled、Status、Observed、Snippet。SetObservation(token,port,secret,enabled) 启停，Hook 端口为 0。模拟工作区不调用。来源取自宿主登记的已关联索引，网页不能提交任意 URL、可执行文件或线程。时间为 Unix 毫秒。BoardCard 的 Source 扩展 remote，Observed 表示采样或通知时间，Activity 仍是会话时间，Request 留空。原端状态只保留在内存，Hook 临时交换只含匹配摘要对应的最小信号。快照按代次串行覆盖，事件只触发重新采样，断开、过期或身份无法对齐时移除旧结论。原端连接不进入 SQLite、备份或日志。

## 体验步骤

1. 在原客户端确认会话目录，添加对应的同步来源。把同一会话关联到两个台面。在「工作台 → 原端观测」点击该来源的「设置」。
2. 对 OpenCode，选择该会话正在使用的本机 HTTP 服务。在本版仅支持默认用户名 opencode。对 Codex，使用原来就以 WebSocket 提供服务的 App Server。对 DSH，填写原 Web Host 显示的端口和连接 URL 中 token 参数的值。不要复制整个 URL，不要使用账号密码、模型 API Key 或新起的旁路服务。
3. 对 Antigravity 或 ZCode，先开启，再复制配置片段。分别合并到项目的 `.agents/hooks.json` 或 `.zcode/config.json`。不要覆盖其他 Hook，不要提交带本机路径的配置。按照原端提示审核信任并重新加载配置。可执行文件移动后重新复制。原端 Hook 协议可能向子进程发送会话正文，Argus 仅读取路由与事件字段，不输出动作、不代为许可。原客户端有机会按其自身策略生成临时文件。
4. 在原客户端发送一项日常任务，回到台面查看同名卡片及来源时间。提问或审批只在原端处理。本端持有的阻塞请求仍可以在本端回答。观测开启期间点原端卡片查看最新状态说明。需要按旧路径打开会话时，先停止该来源的观测。
5. 点击「停止」或退出 Argus。观察授权独立于项目目录定时同步。项目隐藏、安装断开、删除最后一项关联或取消同步来源会收回该来源的观测。重新启动需显式开启。停止不会删除原会话或修改原端的 Hook 文件。

## 实现细节

- 复用 session_index、project_subscriptions、board_members。校验项目、产品、安装、资料库、配置及原线程。快照仅映射当前台面集合中已关联的线程，服务列表可能包含同一来源下的其他元数据，未匹配记录不进 UI 或缓存。Codex 另校验 Codex Home 与账号指纹。OpenCode、DSH 的原实例由用户确认，客户端再核对路径与线程 ID，无法证明其他服务进程共享执行状态。
- OpenCode 先接收 SSE，再读当前目录最多 500 条会话和状态、问题、许可集合。相关变更合并 350 毫秒，并每 10 秒重新校正。普通 run JSON 与 ACP 均未增加外部答复通道。Codex 每 10 秒核对账号与至多 5 页各 100 条 thread/list。未加载、没有匹配和超出范围显示待核实。DSH 每 10 秒读取列表内可用实例的 running；冷记录及未驻留实例不推断执行结果。ACP 的既有本端问答能力见[前版矩阵](131-workbench-delivery.md)。
- 服务请求串行、限定响应大小和等待时间。未获有效响应时停止使用上次状态并要求重连。原端不能保证有序终态，因此不把通知解释成任务成功。每轮快照以最新完整结果替换旧投影。读台面时也检查 30 秒时效，休眠唤醒后不沿用超时颜色。
- [Antigravity Hook 协议](https://antigravity.google/docs/hooks/) 使用 PreInvocation、PreToolUse、PostToolUse 和 Stop。[ZCode CLI](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/apps/zcode-cli/docs/usage/09-hooks.md) 使用 UserPromptSubmit、PreToolUse、PostToolUse 和 Stop。工具请求不等于正在等待人工授权。没有持续通知的长推理会退为待核实。通知仅在项目根目录、线程与来源匹配时显示，串联到本地缓存中有期限的信箱。信箱按摘要命名，只传本机时间和活动类别，宿主约每秒读取。此信号仅供观察，不作为执行或授权依据。
- 主进程、Hook 与模拟演练分离。Windows 入口在 Wails 单实例检查前处理参数。截图专用数据仅存在于 argus_capture 构建。发布二进制不提供数据注入。

## 验收与限制

| 来源 | 本轮已核实 | 留待 Windows 用户环境核实 |
|---|---|---|
| OpenCode 1.19.6 | Linux 独立 HTTP 原服务与本机模型替身。原客户端发起，Go 观察端同线程读取 busy，任务结束列表清除 busy。待决覆盖 busy 另用 HTTP 测试数据验证 | 真实授权问题、用户许可、不同启动方式与自定义服务配置 |
| Codex 0.179.0 | Linux 独立原 App Server 与本机模型替身。原连接发起，另一 WS 连接看到 active → idle。Go 观察端读到进行中。审批标志用协议样本验证 | 实际审批、原桌面或 IDE 是否提供可连接的同实例端口。普通独立 stdio 不在覆盖内 |
| DSH 0.3.0-rc.4 | Linux 原 Web Host 交换连接令牌，成功读取真实空集合。运行中投影使用带 Cookie 的 HTTP 样本 | 真实账号执行、原 Host 长驻任务与 ACP 等待 |
| Antigravity 1.6.2 | 对照官方 Hook 格式和 ACP 能力，Go 信箱用 PreInvocation 合成输入跑通 | 原生 Windows 安装、项目 Hook 信任和进程回调，未实测 Google 账号会话 |
| ZCode 0.18.4 | 核对 CLI 文档及配置执行器源码，Go 信箱用 UserPromptSubmit 合成输入跑通 | Windows 项目配置与信任、真实工具及 Stop 回调 |

### WB-10 · 主流程基准

本地 Chromium 运行实际 React 界面，经隔离桥接使用 Go 与 SQLite。数据为演示会话，未动用户配置，未测试护栏。前端 32 项通过，13 个契约事件一致。Go 主流程覆盖双台面共用同一来源、OpenCode 待决集合、Codex 等待审批、DSH 运行投影及两种 Hook 信箱。OpenSpec 严格校验通过。

- 60 张卡片中，26 项完成、19 项进行中、15 项等待。回答并收到进展后为 26 / 20 / 14。解除一个关联后为 26 / 20 / 13，另一台面仍保留同一等待项。
- 将隔离进程中同一成员的活动状态交替变更 20 次。从宿主确认时间到可见计数更新后的下一帧，P50 为 349 ms、P95 为 410 ms。60 项不变游标读取 20 次，P50 为 5.7 ms、P95 为 8.4 ms。这是一次本机样本，不含外部端采样延迟。不得以该数值推断五款 Agent 的端到端时延。
- 五来源混合台面使用合成投影，3 项活动、1 项外部待答、1 项其他、0 项成功。检查原端说明及流动连线、呼吸线、旋转图标。明暗各一张 2048 × 1152 CSS 视口、125% 像素比的 2560 × 1440 截图。没有使用物理 2K 屏。
- Windows 复验由 [工作台流程](../frontend/scripts/board-journey.mjs) 在本提交的 GitHub Actions 执行，结果以该次日志和截图为准。保留 V3 的 33 个参考场景，其中第 26 项改按 WB-05.1 核对返回台面列表。截图程序独立于发行程序，六张原端和压力场景截图随[体验版](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.140)提供。完整原型对照随交付附件提供。
- 本地从六卡台面进入原会话，答复后在输入框模拟长草稿连续输入。最终 7,220 字符，20 次 input 到下一帧 P50 为 37 ms、P95 为 47.8 ms。此项不含中文输入法和真实超长消息历史。
