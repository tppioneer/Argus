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
