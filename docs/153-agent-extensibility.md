# AGX · Agent 扩展架构与迁移设计

**.217 已实现，现场证据单列。** 基线取社区 main 的 [0.6.0.216 · c524c3a](https://github.com/tppioneer/Argus/commit/c524c3a9489b7c819bad72bf661eac71d6bc0ac5)。[开发计划](02-roadmap.md#agx) · [决策](../openspec/changes/decouple-agent-adapters/design.md) · [逐项验收](../openspec/changes/decouple-agent-adapters/tasks.md) · [验收记录](../openspec/changes/decouple-agent-adapters/verification.md)

## 目标与范围

让下游在同一 Go 模块中用新增文件接入一个标准 ACP 通道。普通会话的安装发现、设置展示、建会话、流式对话、恢复均走公共路径。需要独有认证、权限或命令行参数时，由适配器提供。已有五款产品的默认行为、历史和可用能力是兼容基线。

社区仓库只维护通用契约、内置产品和无厂商信息的验证样例。私有适配器、品牌、凭据接入、内部地址、打包与发布由下游在内部仓库维护。GitHub 不创建企业分支，不引入指向私有模块的依赖。产品不增加插件管理页、远程下载、动态加载或任意命令配置。

## 现状与改造位置

| 当前入口 | 迁移目标 | 继续复用 |
| --- | --- | --- |
| [Adapter 与 Catalog](../internal/agent/capabilities.go)、[programs.go](../internal/live/programs.go) | 程序名、路径校验、检测和安装说明随通道注册 | 可信候选、文件身份、探测缓存、手动指定和版本选择 |
| [AgentHistory](../frontend/src/ui/AgentHistory.tsx)、[LiveWorkspace](../frontend/src/ui/LiveWorkspace.tsx) | 按产品列出卡片，按场景选择可用通道 | 设置页、统一下拉、输入框与会话列表 |
| [engine.go](../internal/live/engine.go)、[opencode.go](../internal/live/opencode.go)、[adapter_turn.go](../internal/live/adapter_turn.go) | 用已绑定通道查找执行器，逐步移走 external 和运行时产品分支 | 命令去重、SQLite 事务、排队、消息事件与进程回收 |
| [allocation.go](../internal/live/allocation.go)、[bot_models.go](../internal/live/bot_models.go) | 由产品清单初始化负载与合法键 | 候选过滤、轮询和原子游标更新 |
| [native_acp.go](../internal/live/native_acp.go)、[native_access.go](../internal/live/native_access.go) | 原生来源和权限分别声明，ACP 注册不自动授予同步或审批能力 | 协议客户端、绑定校验与逐会话权限回执 |
| [bot_controller.go](../internal/live/bot_controller.go)、[extension_targets.go](../internal/live/extension_targets.go) | 主控、执行者、原生工具配置分别接入 | 内置 MCP、来源校验、调度、工作树、交付审批和回执 |

## 运行边界

1. **构建与启动。** 在 Go 组合入口装配内置注册项。允许同包的新增注册文件贡献工厂，按显式顺序和稳定 ID 排序，检查冲突后冻结。每个 Live Service 创建独立 Catalog、缓存和会话。禁止后注册项覆盖已有项。注册描述不启动 CLI，不接受来自 WebView 的工厂、参数或可执行路径作为可信来源。
2. **契约与依赖方向。** 公共类型与可选接口归属 internal/agent。Live 持有会话、调度、授权及存储，适配器依赖公共类型，通过受限回调报告事件。过渡期用 Live 包内薄封装调用现有实现，避免适配器导入 Live 私有 session、数据库或反向依赖 UI。先使现有路径可替换，再按需迁移文件。
3. **对外可见性。** Wails 向普通工作区提供只读目录。前端按稳定键合并运行状态，不能用展示名判断能力。Mock 使用相同视图契约及自己的样本，不访问真实注册表、进程和仓库。启动只读目录与路径发现，实际版本和会话状态继续按需核验。
4. **执行。** 新建时按产品首选安装及场景选通道。续聊、排队和待决回复使用原绑定。宿主核实项目、安装、身份、请求和执行序列，选择提供者。协议事件仍经宿主更新会话、工作台和 Bot。适配器无权直接改库、授予权限或提交 Git。
5. **隔离。** 目录只保存公共描述。安装状态按通道、程序身份和配置上下文区分。运行中的连接沿用自己的探测快照。重检更新后续连接，不改变执行中的任务。记录诊断仅保留必要的能力、阶段与原因，不输出原始配置或令牌。

## AGX-01 至 AGX-02 · 身份和能力

| 概念 | 约束 |
| --- | --- |
| ProductID | 设置、默认模型、产品池和负载的稳定键。显式声明，不截断名称 |
| ChannelID | 安装、协议路由及会话的稳定键。保留 Installation.Agent 和历史通道值 |
| Protocol | 选择可复用协议实现。多产品可共用协议，协议相同不意味着产品或权限相同 |
| Installation | 现有的程序、版本、来源、模型与能力快照，不等于原生账号或线程 |
| 原生绑定 | 复用各通道的来源、命名空间、账号或配置身份、项目目录、线程 ID 和一致性校验 |

内置映射保持 codex → codex，opencode 与 opencode-acp → opencode，dsh → dsh，agy → agy，zcode → zcode。保留旧数据中空标识指向 Codex 的兼容读法，仅限既有语义。其他未登记标识保留记录并提示不可用，禁止切换到另一产品重发。

保留 Adapter 的 ID、Discover、Inspect。[channelSpec](../internal/live/registry.go) 按通道组合以下职责。现有协议继续调用原执行器，新增标准 ACP 通道使用 [ACPRegistration](../internal/agent/acp_registration.go)。

| 接口 | 所有权与约束 |
| --- | --- |
| sessions · sessionProvider | 构造独立连接，处理新建、恢复、发送、增量、引导、中断、结束。已有协议用工厂复用 |
| modelCatalog · Installation | 提供模型、原生模型标识、推理选项、上下文与切换回执。宿主决定轮询 |
| history · link · rename | 分别声明枚举、回放、续聊、标题和归档的读写能力，返回绑定依据 |
| permissionProvider | 区分请求转发、会话模式、进程预设和实际生效回执 |
| botProvider.worker · restrict | 提供任务进程配置、工作目录和任务工具约束，按现有级别区分分析和修改 |
| botProvider.controller · launch | 核实主控隔离及可见工具范围，接入宿主 MCP，不获得执行者权限 |
| extensionProvider | 解析原生作用域、配置归属、发现和安装方式，区分当前可见与已授权 |

某动作可用须同时满足适配器实现、所需的安装或协议证据、当前模型与会话约束、用户授权及宿主策略。区分待检测、支持、不支持和暂不可用。缺少可选项不得抹去已证实的基础对话能力。不能从 Usable、ACP、WorkerTools 或企业产品名称推导出审批、主控、任意工具访问或模型来源。模型来源沿用已有可信元数据，未知保持未知。

## AGX-03 至 AGX-05 · 界面、传输与选模

- 目录描述提供产品、厂商、内置图标键、安装引导、通道顺序和适用场景。前端将产品卡片与通道探测拆开，用按通道挂载的子组件或统一查询保持 React Hook 顺序稳定。设置保留未安装产品，新会话只列可选通道，旧会话展示原绑定。首次接入、交接、同步、Bot、工具与技能共用目录。原有位置、快捷操作和 46px 顶栏保持不变。
- 先把 Codex 独立 App Server、OpenCode Run、ACP 和 ZCode Protocol 包装成执行入口。复用原有进程生命周期。共享 ACP 处理初始化、创建、resume 或 load、增量和结束，厂商差异在启动、模型选择、权限和结束钩子处理。会话恢复不自动发送。文件、技能、斜杠命令、问题与权限回复保持既有通道语义。
- 分配前以注册产品初始化负载，将活跃通道映射到产品。OpenCode 两通道合计一次，普通会话和每个 Bot 的游标独立。固定主控沿用至汇总，执行任务按各自产品池分配，保留显式池、旧偏好和模型原始 ID。已有线程和运行任务不跟随新设置换模。详见 [模型分工](152-bot-model-routing.md)。

## AGX-06 至 AGX-09 · 原生能力与授权

- 原生同步复用候选复核、既有绑定和本地移除记录。按能力显示部分或完整消息，恢复后继续原线程。只有支持的动作才能下发原端，归档、清理和本地移除保持独立。工作台继续反映 Argus 内执行状态。
- 权限保留[现有语义](141-agent-session-access.md)。用户选择、启动预设、真实生效状态分开。待决问题只阻塞来源会话，回复仍绑定执行和请求，重连不从历史授权自动提权。
- Bot 先按角色、安装版本和工具隔离证据筛选，再根据用户授权执行。主控只能编排、汇总和按明确授权查询。工程执行和业务写入遵守 [R6](63-my-bot-architecture.md#agent-tools) 强制委派。保留原有自动唤醒、任务归属、Worktree 隔离、Git 分级授权及授权范围。主控约束由原生限制与宿主共同落实。
- 扩展按用户、项目、配置档和通道解析。沿用 [工具授权 V3.1](150-bot-tools.md) 的显式工具选择和授权修订号。安装、发现、主控可见、实际调用分别取证，普通会话工具不自动进入主控。维护原端配置及既有覆盖顺序，不引入第二套配置源。

## AGX-10 · 下游接入与升级

在同一模块的独立目录新增适配器，在组合入口同包新增一份带构建条件的注册文件，由它引用新增目录。公共构建不引用可选包。下游自行维护私有文件与依赖，遵守 Go internal 导入范围。向目录返回公共图标键或默认图标，通用场景不要求前端增加分支。自定义协议和专用 UI 超出标准 ACP 零修改验收范围。

以本地、非默认构建的中性 ACP 样例核实接入成本。以 AGX-09 完成后的社区基线计算差异，接入步骤只允许新增样例和注册文件，既有文件修改数为零。验证后回到默认构建，仍为五产品六通道。样例不依赖企业仓库、外部账号或私有服务，不进入正式包。

## 迁移与回退

- 首先采集原路径的六通道证据，按工单替换单一职责。新旧路径对照只比较同一次探测或已记录的数据，禁止双发消息、双写设置、双重审批或重复派发。
- 不改 SQLite 表、原生数据库、历史标识和 JSON 键。新目录不作为第二份持久化偏好。保留未知条目，存量会话、授权修订、Bot 池和移除记录可供原版本读取。若需破坏性存储变更应另行设计。
- 在每项合入前复核最新 main 对现有五款产品的变更。差异未解释时停止迁移该职责，保留上一个可用入口。后续可回退对应实现提交并重新构建，不通过删除用户数据回退。未完成兼容核对不移除旧入口。交付记录分开注明静态审查、回环、真实客户端及外部服务证据。

### 如何在下游仓库接入标准 ACP 程序

1. 以 [样例适配器](../internal/agxsample/adapter.go) 为起点，在同一模块的独立目录返回 `agent.ACPRegistration`。为产品选择永久 ID，首通道沿用此 ID。Binary 填程序基础名，ServerName 填初始化响应中的真实名称，Guide 可选。不要把登录态、绝对路径或命令行放入目录。
2. 在 `internal/live` 新增一个带下游构建标记的 Go 文件，参照[样例注册](../internal/live/agx_sample.go)。在 init 阶段提供 Inspect 并调用 registerACP。探测必须核实版本、协议握手、模型与实际支持的特性。示例只有一个固定模型，实际产品应读取原生目录。Command 使用宿主核准的程序路径和工作目录，响应上下文取消，返回稳定且不含凭据的配置身份。核对初始化身份和恢复协议后再声明 Resume。
3. 普通对话自动进入设置与新会话候选。只有实现兼容的原生列表与绑定核对才能启用 History。仅能恢复已知线程的实现继续关闭它。默认不授予 Bot 角色、权限切换、工具配置或业务写入。需要这些能力时单独适配相应提供者和宿主校验。非标准协议、独有 UI 或特殊安装布局仍可能需要修改公共代码。
4. 在下游构建流程传入自己的构建标记。同步社区升级时保留独立文件，先跑默认构建，再跑带标记的构建并核对旧数据副本。保留原 ID 和原始模型标识。无需把内网配置、安装包或下游分支上传到社区。

从仓库根目录执行以下命令可复现样例。测试将临时程序加入自己的 PATH，并使用独立数据目录。无需账号或联网推理。

```sh
go test -mod=readonly -count=1 -run '^TestCommunityDirectory$' ./internal/live
go test -mod=readonly -count=1 -tags agx_example -run '^TestAdditionalACP$' ./internal/live
git diff --name-status 4e47165 8b5370f
```

[样例服务](../internal/agxsample/cmd/main.go) 和[主流程](../internal/live/agx_sample_test.go)只模拟一个 ACP 线程及流式回复。四个样例文件均受 agx_example 约束。默认 Windows 打包命令不传该标记。
