# 我的 Bot · 自主执行交付记录

[验收设计](135-bot-autonomous-execution.md) · [路线图](02-roadmap.md#bt-plan) · [进度](../openspec/changes/enable-bot-autonomous-execution/tasks.md)

## BT-02 · Windows 0.6.0.145

- 主控可对当轮明确的多个事项先建分工、再按所选项同轮派发只读分析。支持同一行的数字问题单列表。仅规划、引用往轮材料或修订分工时保留核对入口。当前仍用原有材料分析通道。
- 新批次 Contract=1，Task.Mandate 和 Task.Context 随任务快照及历史修订写入 SQLite。按任务核实来源、执行者、范围与尝试。卡片显示当前授权，独立追加只获本次分析权限。未改变旧批次授权。
- MCP 分开 planVersion 与 expectedRevision，保留旧版 planRevision 输入兼容。契约校验同时检查既有审批与新派发示例。
- 主流程 TestBotMandateDispatch 使用真实 SQLite 和受控 MCP 参数验证同轮两项委派、两份独立授权与第三项追加。TestCodexConversation 使用 Linux 本地 Codex CLI 与受控模型验证卡片选择、分工、派发与续接。前端 32 项、13 事件回放、Go 主流程及 Windows amd64 交叉构建通过。不代表真实在线模型、Windows 原生权限或企业远端验证。

## BT-03 · Windows 0.6.0.146

- 新批次的可写任务先持久化准备记录，在服务锁外建立工作树，再按任务归属回填目录、分支、基线与目录身份。完工或重试时继续核实原树。只读任务不建树，后续确认修改时提前准备。普通会话与旧批次维持既有路径。
- 归档沿用目录归属、活跃状态、变更和未跟踪文件核对，删除后保留 released 记录及分支。对中断后无法确认的现存目录提示核对，不自动覆盖。
- 复验发现并发回执可能让预占修订过期，现只在保存成功后更新本地修订。原对话主流程断言允许紧邻回复的释放事件，仍检查同一回复 ID、正文与事件顺序。
- TestBotWorkspaceReservation 核实真实临时 Git 项目两棵树、原树复用和主目录草稿。TestTaskWorkspace 覆盖归档清理。前端 32 项、13 事件回放、Go 主流程、Windows x64 交叉构建通过。两版 Linux Codex 配合本地受控模型联验，Git 使用临时远端，企业 MR 为本地别名模拟。Windows 客户端由 CI 另验。

## BT-04 · Codex 工具适配决策

本机协议同时声明 thread/start.dynamicTools 与 item/tool/call 时，子执行者优先使用 App Server 原生动态工具。保留只读进程与禁用内置终端，Go 对每次请求核对当前任务、授权、线程、回合及目录身份。读、搜、编辑和检查工具均不开放通用命令。读仓仅对本次指定项目，材料任务不提供工具。每项验证明确标出类型，静态检查不能冒充项目测试。普通聊天和主控不注册这些工具。

- TestCodexWorkerTools 在独立 Git 项目中验证 App Server 将 repo_search → repo_read → repo_edit → repo_check 真实回调到宿主。回执核对四个调用、Go 语法、工作树文件内容与主工作区原内容。两版 CLI 使用本地 Responses 服务，不发送样本到外部模型。
- 前端 32 项、13 事件回放、Go 主流程和 Windows x64 交叉构建通过。当前编辑为唯一文本片段替换与新建文件，支持按行读取，检查类型为 Go 语法、JSON 语法和文本可读性。未开放任意终端、全盘文件系统或外部 MCP。

## BT-05 · 自主工程验证设计

保留原生工具通道，编辑按任务汇集多个文件。新增 repo_test 在本机已有的 Docker Linux 容器环境中执行项目验证。它是可选的隔离执行器，无需让用户选执行模式。仅使用本地镜像，不安装、不拉取、不挂载宿主目录，不带入 Git 或宿主凭据。工具从 Go、Node、Python 和自备项目验证入口中选择，模型不能指定宿主可执行文件或容器参数。缺少环境时其余检索、修改和静态检查仍可用，交付保持待验证。事实记录区分分析、静态检查、测试命令退出和已核实内容。

### 验证与运行条件

- repo_edit、repo_move、repo_remove 按工作树内的内容与路径执行。单文件工具按需分页，文本文件上限 4 MiB。按执行记录摘要与路径。具备工具的执行者可自然语言汇报。材料分析、静态检查和项目测试分别标注，不由模型自报测试通过。
- 本机 Docker 只连接本地 socket 或 Windows 命名管道。支持预装 golang:1.26-alpine、node:22-alpine、python:3-alpine、argus-check:local（项目自备 /usr/local/bin/argus-check）。非特权、断网、临时文件系统。快照排除点路径、构建目录、部分凭据文件和符号链接，限制 96 MiB 和两万文件。依赖不齐时明确返回未验证，禁止退回宿主 Shell。
- TestWorkerProjectVerification 使用本机临时 Linux 容器，两个文件通过项目校验脚本，退出码为 0，并核对快照指纹。该样本不代表所有项目依赖可用。Windows Docker Desktop、外部模型与企业验证脚本待现场确认。

## BT-06 · 项目偏好与交付

项目默认建议保存在 agent_preferences 的独立项目映射中。核对面板可显式套用、修改并保存。只有对本次所选任务点击确认或由宿主核实明确用户交付依据后，授权才生效。每条源分支可见，同步以 MR 目标为基线。隔离验证回执绑定镜像 ID 和项目内容指纹，托管工具产生的文件由宿主按每次编辑前后摘要重新核对。

- WorkerFacts 按调用顺序核实多文件内容。首次验证后若执行同步则在新基线上复测。按明确路径提交，回读父提交和变更路径，在隔离检出目录比对最终提交的快照。若与已测快照不同，使用同一镜像复测实际提交。未通过不推送。交付与未知状态均保留回执。
- TestWorkerDelivery 用 SQLite 保存项目偏好，在专用临时 Git 仓库及本机 Docker 完成双文件验证、同步、复测、提交并核对临时裸仓库远端引用。企业 git mr 使用本地别名模拟。暂只提供企业 git mr 入口，需在现场核实真实目标与链接，未接入额外 PR 提供方。
- 前端 32 项、契约回放 13 个事件、Go 主流程及 Windows x64 交叉编译通过。以上均不等同于外部模型或企业远端验收。

## BT-07 · 按最终证据唤醒主控

主控只接收脱敏的验收信息。每个原始执行结果关联独立证据版本和补验键。补验只运行项目已有的隔离校验，不生成用户消息，不扩大修改或交付授权。常规进展、未结束的补验与交付不触发结果汇总。重启对中断的操作提示人工核实，禁止自动重提。

- 新任务通过 Task.Review 记录验证、交付、待办、证据版本和补验键。自动补验按工作树、验证器与文件最终摘要去重，每项上限两次。已尝试而未通过的测试不会循环重试。只识别根目录 go.mod、package.json、pyproject.toml。未识别时保留未验证结果。
- 联验发现旧版修订补全逻辑会在验证通过后改变新任务的执行指纹，导致交付停在等待中。已将旧版补全与新版验收记录分开。
- TestCodexWorkerDelivery 在 Linux 的 Codex 0.172.0 和 0.179.0 各完成一次真实 App Server 调用、独立树修改、宿主自动补验、单行提交说明、临时远端分支回读。每次从执行回执 v1 到补验 v2、交付 v3，只出现一条结果唤醒，数据库重开后引用一致。补验镜像运行样本常量内容断言，模型使用本地受控响应。TestCodexConversation 另验并行汇总和续接。前端 32 项、13 事件回放、Go 主流程及 Windows x64 交叉构建通过。
- [BT-02 构建](https://github.com/tppioneer/Argus/actions/runs/52106132974) 和 [BT-03 构建](https://github.com/tppioneer/Argus/actions/runs/52106548591) 已完成，体验版分别核对到对应提交和四件附件。Windows 实际用户环境、Docker Desktop 和在线模型仍需分开验收。

## BT-08 · OpenCode 两代 ACP 适配

同一套仓库工具通过每回合独立的本机 MCP 端点提供给 ACP 子执行者。工具只接受已登记的任务和会话，不提供主控派发工具。1.x 使用独立配置与 pure，2.x 使用独立的 CLI 目录和 permissions 数组，在启动前核对 debug config 的配置来源。原生 shell、子代理和外部目录均禁用。项目验证沿用隔离验证器。

- TestOpenCodeWorker 用官方 Linux CLI 1.19.6 和 2.6.7 独立跑通。两次真实 ACP 握手均声明 HTTP MCP。受控模型收到七个 argus_repo_* 工具，调用检索、读取、修改 calc.go、新建 notes.txt、语法检查，随后用同一线程追加读取新文件。每次启动临时端点，服务端每次重新校验任务权限。未放开外部目录、原生命令和再次委派。这里的验证是 Go 语法检查。
- 2.x 未提供 1.x 的 --pure。仅在独立目录内加载经 debug config --standalone 核实的权限。模型查询也使用 standalone。旧版 run 路径保留。2.x 外部原生历史的索引与恢复不在本次能力声明内。Windows 流程分别下载并核对两代官方包，实际结果以对应构建为准。
- 已核对 [BT-04 Windows](https://github.com/tppioneer/Argus/actions/runs/52107014751) 两版 Codex 的 TestCodexWorkerTools 均通过，发布四件附件。Windows 仓库工具实测包含检索、编辑及 Go 语法，未包含真实在线模型或 Docker Desktop。
- 同步复验 OpenCode 1.19.6 旧 run 及 ACP 会话、两版 Codex 工具与交付闭环。前端 32 项、13 事件回放、Go 主流程和 Windows x64 构建通过。

## BT-09 · DSH 任务与普通会话分离

沿用官方 ACP profile、已核对的 bundle 指纹和会话独立 DSH_HOME。进程 cwd 与会话 cwd 都是 Argus 会话目录，由本回合 MCP 将工具访问限定到任务树。普通会话和原生历史不注册工程工具。保持关闭 DSH 内置终端、通用文件系统及子代理。仅用 ACP 声明且本地绑定的 HTTP 工具执行检索、编辑及验证，不依赖 never 自动准许。

- Linux 官方 DSH 0.3.0-rc.4 的 TestDshAnalysis 验证无工具的旧对话与模型切换。TestDshWorker 使用本机受控 Messages 响应，实际收到七个 mcp__argus__repo_* 工具，完成检索、读取、改常量、新增说明、语法检查和原线程续读。TestParallelProposals 另验两款真实客户端配合本地受控模型及临时 Git 的原交付流程。
- Windows 回归 [BT-05](https://github.com/tppioneer/Argus/actions/runs/52107398525) 中两版 Codex 的主控汇总都正确归类了缺口，但漏掉可见的「分析待核对」状态。恢复状态和查看原文的提示，保留原 WebView2 断言。依赖本次修复的早期构建不补签标签、不跳过验证，后续通过 CI 的体验版包含累积改动。
- 本轮前端 32 项、13 事件回放、Go 主流程、两款 CLI 与 Windows x64 交叉构建通过。

## BT-10 · 按实际协议接入

ZCode 4.2.0 在原独立协议中通过 session/create、session/resume 分别传递会话级 MCP 工具清单，宿主核对执行身份与回执数量。Antigravity 在独立于普通 ACP 的专用目录核实权限，先提供只读仓库工具。无实际 Windows 沙箱与账号证据时不声明可写。

| 执行者 | 检索和读仓 | 编辑与验证 | 恢复及环境 |
| --- | --- | --- | --- |
| Codex 0.172.0 / 0.179.0 | App Server 动态工具，Windows CI 与 Linux 均完成实调用 | 已核对工作树写入、语法检查。Linux 另验隔离项目检查与临时远端 | 本地受控模型，真实进程和 SQLite |
| OpenCode 1.19.6 / 2.6.7 | ACP + 任务 HTTP MCP | 两文件变更、语法检查，隔离测试共用宿主 | Linux 两代及 [Windows adapters](https://github.com/tppioneer/Argus/actions/runs/52109165018) 作业通过，原线程再次读取新文件 |
| DSH 0.3.0-rc.4 | ACP + 任务 HTTP MCP | 两文件变更、语法检查，无通用终端 | Linux 受控模型完成原线程续读，未写入日常配置 |
| Antigravity 1.6.1 | 官方 CLI 专用身份握手声明支持 HTTP MCP。受控 ACP 对端通过真实任务端点读取 calc.go | 暂不开放编辑、终端和网页 | argus-worker-read 独立配置。登录后读仓和续接、Windows 版本与沙箱现场待验。需修改时用户可改选已具备能力的执行者 |
| ZCode 4.2.0 | 独立 NDJSON 协议，受控模型收到七项任务工具 | 真实工作树双文件变更、语法检查。仅匹配本轮工具可响应 allow_once，无持久授权 | Linux 源码构建，TestZCodeWorker 重连原线程后再次读到说明文件。TestZCodeCLI 复验普通对话无工具。Windows 发行包待验 |

全表模型响应均为本机受控样本。未用厂商在线模型作结论，未把容器测试视为任意终端能力。普通会话、主控和旧批次保持各自既有授权。
- 前端 32 项、13 事件回放、Go 主流程、Windows x64 构建通过。TestAgyWorker 使用受控 ACP 对端，TestAgyHandshake 使用官方 1.6.1 进程。读仓与协议握手为两项独立证据。

## BT-11 · 对话中的任务目标和交付结果

新任务以分析或修复为目标。选择修复后才展示验证通过后如何处理。明确显示仓库、分支和本次所选任务，确认后直接派发。项目建议只用于预填。用任务详情和交付记录代替逐文件审批，旧批次保留原入口。已关联的子会话在工作台显示补验和 Git 回执，待答仍复用原决定。尚未创建会话的业务问题留在 Bot 与待处理中心，避免为台面伪造会话。

- 0.6.0.154 通过前端 32 项、13 事件回放、Go 主流程与 Windows x64 交叉编译。Chromium 中以共享组件运行明暗 Mock，完成选择 MR、校对五条分支、同步选项与单次派发。未计作 Windows 实机。
- 两版 Codex Linux 官方进程使用本机受控模型，确认后直接执行、自动补验、推送到临时裸库、一次唤醒，重开核对会话卡片显示已推送。
- 早期版本的 WebView2 脚本在状态文案与目标输入框重名处中断，分别恢复状态前缀并按角色和全名定位。新版仍要求五条源分支、一次授权、待处理答复、结果回看和跳转原会话。发布以 Windows CI 完整通过为准。

## BT-12 · 十单联验与回收

首次联验发现追加后默认订阅保留了旧全集，导致同一决定重复提醒、旧全集和新全集各做一次汇总。默认集合在每次事务提交时重新计算，仅显式订阅落为固定集合。按决定 ID 去重。归档按创建线程时的协议目录校验，保留主仓绑定、工作树身份、账号及归档回读核对。上述变更只针对新任务，历史批次兼容既有订阅。

子会话的「本次要求」与「查看完整派发指令」现在取自实际派发内容。建树后重新读取数据库时保留子 Agent 提示词。仅分析的追加项不带原任务的目标、远端或工作树。

### 受控联验 · Windows 版本 0.6.0.155 对应源码

[主流程用例](https://github.com/tppioneer/Argus/blob/c70403a96a841871273e7199543bdb76ce506c5f/internal/live/portfolio_test.go) 在 Linux 以 Codex App Server 和 DSH ACP 两个真实 CLI 驱动。使用固定的十项分工输入、临时仓库、空白专用配置、独立 SQLite、隔离 Linux 容器和本机裸仓库。两个供应端的首次请求互相等待，以确认实际重叠。模型内容和企业 `git mr` 回执由本机模拟。样本仅验证任务链路，未测在线模型的决策质量。

以一次授权开始计时，单位为秒。两轮与其他构建同机运行，耗时不作版本性能对比。

| 执行者 | 首份回执 | 八项完成 | 含追加共十一份回执 | 唯一汇总 | 含重开与清理的用例总时长 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Codex 0.179.0 + DSH 0.3.0-rc.4 | 5.80 | 11.58 | 13.70 | 14.01 | 16.08 |
| Codex 0.172.0 + DSH 0.3.0-rc.4 | 4.66 | 9.35 | 10.55 | 10.80 | 13.08 |

两轮峰值均为 3，名额 3。七项各自修改文件，由宿主自动补做一次隔离内容检查。容器内断言样本中只有预修复项和当前项的常量值为 2，未使用完整 Go 编译镜像。逐分支核对提交、远端引用和按提交生成的模拟 MR 标识，7/7 可追溯。第一次运行的脱敏记录如下。临时库不保留，表中短提交号仅供核对该次记录。

| DTS | 执行结果 | 源分支 | 本地与裸库一致的提交 | 模拟 MR |
| --- | --- | --- | --- | --- |
| 104821 | Codex 修改并验证 | fix/argus-43xdyb7akarg | c21747dbd1 | c21747d |
| 104822 | Codex 修改并验证 | fix/argus-6oxrnd7owctj | 2d7ac3bebd | 2d7ac3b |
| 104823 | Codex 修改并验证 | fix/argus-kejciiqthfcw | 4240101682 | 4240101 |
| 104824 | Codex 修改并验证 | fix/argus-svrh6epnoeyf | 1ce8ffc93a | 1ce8ffc |
| 104825 | Codex 修改并验证 | fix/argus-2pfdqjska4h3 | 6e17658813 | 6e17658 |
| 104826 | Codex 修改并验证 | fix/argus-lhgjjrpocxok | 4d5199174e | 4d51991 |
| 104827 | Codex 修改并验证 | fix/argus-uf4t4ahrxcgv | 9d45015e67 | 9d45015 |
| 104828 | DSH 读到常量已为 2，未改动 | — | — | — |
| 104829 | 原单补充口径，答复保留现值后核对 | — | — | — |
| 104830 | 收到 104829 的执行结论后启动 | — | — | — |
| 104831 | 独立追加，只读核对 | — | — | — |

- 每轮一次初始确认，业务决定一次、首次无预选。逐文件、逐命令、重复授权均为零。等待期间主控释放回合，其他八项照常完成，先处理追加再答复。终态只触发一次主控汇总，11 项的执行 ID、结果和来源会话逐一相符。
- 重开保留 11 项结果指纹，已交付的七张卡片与回执一致。通过官方 CLI 同步归档这七项，再回收对应工作树，保留分支，主目录仍在 develop 且干净。
- 复现时使用专用 Linux 环境，设置 ARGUS_TEST_CODEX 为真实 CLI 文件、ARGUS_TEST_DSH_BIN 为官方 npm 安装的 node_modules/.bin 目录、ARGUS_TEST_CHECK_IMAGE 为本地可用的带 sh 和 tar 的 Linux 检查镜像。执行 `go test -mod=readonly -count=1 -timeout 150s -v ./internal/live -run '^TestBotPortfolio$'`。三项未同时提供时该专用用例跳过，常规 CI 的通过不能代替本项。
- [BT-11 Windows 运行记录](https://github.com/tppioneer/Argus/actions/runs/52110452664) 中，双版本 Codex WebView2 对话和外部适配作业通过。0.6.0.148 至 .153 的早期 Windows 截图流程未通过，未绕过发布门禁。BT-12 随体验版提供五项派发示例中授权、业务决定、并发、汇总、回执的明暗运行图，均为独立测试配置和回环模型，与上述 Linux 十单联验分开。
- **待现场验收**　Windows 上真实在线模型与企业仓库、Docker Desktop 镜像与依赖、企业 MR 目标与回链、Antigravity 登录及权限、ZCode 实际发行包、工作台往返和焦点保持。请在获准的样本项目按[十单步骤](135-bot-autonomous-execution.md#bt-12)核对。正式版尚未批准。

本地复核通过前端 32 项、13 事件回放、Go 主流程、Windows x64 交叉构建、两版 Codex 与 DSH 的上述十单联验。发布脚本按工单收集 Windows 同一客户端的运行图，在原有四个发行附件之外逐一核对截图摘要。

## BT-12.1 · 确认窗口的授权说明

检查 [0.6.0.155 运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.155/bot-scope-dark.png) 时，1340 × 836 下弹窗和任务列表各有一个滚动条，吸底按钮覆盖了权限说明。将说明与按钮独立放在底部，标题固定，表单和列表共用一个滚动区域。保留授权内容、分支范围和派发逻辑。Windows 脚本分别在明暗外观检查说明和按钮的位置，滚到末项核对最后一个分支完全显示。

- [BT-12 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/52111491569) 全部通过。[体验版 .155](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.155) 的 14 个附件已下载并核对 SHA-256，标签、发布记录和提交 36a2032 一致。
- .156 在 1340 × 836 的共享 Mock 组件中复核明暗外观，弹窗内容与视口同为 648 × 784，只有表单滚动。可查看五条分支，最后一项完整可见，说明及按钮未重叠。前端 32 项、13 事件回放、Go 主流程及 Windows x64 交叉构建通过。真实客户端截图随 Windows 验收流程生成。
