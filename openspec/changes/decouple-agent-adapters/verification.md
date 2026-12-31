# AGX 验收表 · 0.6.0.217

设计基线为 [main .216](https://github.com/tppioneer/Argus/commit/c524c3a9489b7c819bad72bf661eac71d6bc0ac5)。下表给出应保持的行为。历史证据不能代替改造后的测试。起始 main 为 62be205，候选为 v0.6.0.217。在相同原生版本和相同授权范围内对照，不将可选能力升级为所有产品必备能力。

## 六通道回归矩阵

每行都核对发现、设置、首发、进度、结束、关闭重开、按原能力续聊、模型选择和工作台状态。逐通道保存前后结果，同产品的另一通道不能代验。

| 产品与通道 | 身份、历史和消息 | 模型、权限和特有行为 | Bot 与扩展重点 | 状态 |
| --- | --- | --- | --- | --- |
| Codex · codex | 独立 App Server，按原安装和来源继续 thread，流式、排队与引导，活动与归档同步 | 原生档位、上下文、默认与完全权限的实际回执 | 固定主控及汇总、原生白名单、批量派发 | CLI 0.179.0 回环通过 |
| OpenCode · opencode | Run JSON 建会话和已有会话恢复，保留原程序选择 | provider/model、variants 与原生 --auto 按安装声明，和 ACP 共用产品池 | 保持 Run 的原有角色范围，主控走 ACP | 1.19.6 Run 回环通过 |
| OpenCode · opencode-acp | ACP 消息、原端项目列表及可用的 load 或 resume | 原生配置选模和推理、用量事件、单次授权记录 | 按已支持版本保留独立权限配置与工具范围 | 1.19.6 ACP 回环通过 |
| DSH · dsh | 按 profile 识别线程，resume 后保留已知历史和部分覆盖标记 | 保留模型元组、reasoning_effort 和进程预设语义 | 临时配置与任务委派限制、原生配置归属 | 0.3.0-rc.4 回环通过 |
| Antigravity · agy | 统一登录、自动准备配置、按原目录恢复、流式事件与提问 | 保留完整模型 ID 和推理选项，按实际声明显示上下文与权限 | 按现有版本门槛核实独立主控及工具清单，登录实机证据单列 | 1.6.1 真握手及协议夹具通过，账号待验 |
| ZCode · zcode | 桌面内置与独立程序分别记录，保留占用核对、订阅快照、原线程续聊 | 自定义模型、原线程切换、推理档位和模式回读 | 保留受支持版本的隔离数据目录和工具授权 | 4.2.0 CLI 回环通过，桌面见下表 |

依据见 [会话管理](../manage-synced-sessions/design.md)、[权限](../../../docs/141-agent-session-access.md)、[推理与上下文](../unify-agent-effort/design.md)、[输入](../../../docs/149-conversation-input.md)、[Bot 工具](../../../docs/150-bot-tools.md) 和 [模型分工](../../../docs/152-bot-model-routing.md)。

## 执行顺序和判定

1. **AGX-01、02** 用授权的旧版数据副本记录安装选择、目录顺序、项目、线程与绑定、队列、Bot 及池、权限来源、原生同步范围和本地移除标记。对照只读快照，不采集密钥、消息正文或用户原始配置。
2. **AGX-03、04** 保存 Windows 真实界面的首次接入、设置、普通对话和恢复截图，与同尺寸明暗主题基线比较。记录每次操作关联的会话、执行、请求、终态和发送次数。Mock 截图单列。仅核对原先支持的引用、排队、引导、问题和中断路径。
3. **AGX-05、06** 在 Run 与 ACP 各运行一个会话，核对同产品两份活跃负载和现有游标。已同步项目续聊后核对原线程身份与新增消息。观察重启后的归档、标题和本地移除决定，记录覆盖度。
4. **AGX-07、08** 记录权限来源、主控与执行者的进程约束、任务来源、结果对应关系和汇总次数。沿用四模型、十单、并发三的既有场景，核对主控与汇总同一固定模型，执行者只在指定池内，峰值不超过三，十项各有独立来源和终态。记录模型分布、耗时和 Token，标明环境和口径。交付核对截至已有授权范围，不额外触发真实推送。
5. **AGX-09** 记录工具来源和作用域、授权修订、原生可见清单及选中工具调用回执。普通会话、Bot 主控和执行者分别记录。沿用用户授权的样本。
6. **AGX-10** 固定样例引入前的提交，在隔离构建仅新增注册和适配器文件。保存包含新增文件的完整差异，已有文件修改、删除和改名均为零。目录为六产品七通道。样例完成发现、设置、首发、增量、结束、重启后原线程续聊。默认构建回到五产品六通道，按第一步记录复核原有项目与会话。

## 每项交付证据

| 工单、通道与能力 | 起始和候选 SHA、原生版本 | 环境、旧行为与证据 | 新行为与证据 | 结论与待办 |
| --- | --- | --- | --- | --- |
| AGX-01、02 · 目录和升级 | 62be205 → .217 | 基线五产品六通道，OpenCode 双通道 | TestCommunityDirectory 核对顺序与身份，旧库回读见下 | 通过，客户现场路径待验 |
| AGX-03 · 前端 | 同上 | npm run verify 通过 36 项，回放 13 事件 | 37 项，13 事件一致，新增目录、分组和角色主流程 | 通过，Windows 同尺寸明暗截图另验 |
| AGX-04 · 会话 | 见上表原生版本 | 原有发送、排队、交互和线程恢复用例 | TestCodexConversation、TestOpenCodeSession、TestOpenCodeACP、TestDshAnalysis、TestAgyOrdinaryConversation、TestZCodeSession | Linux CLI 回环或协议夹具通过，未调用线上模型 |
| AGX-05 · 模型 | 62be205 → .217 | 固定主控，独立执行池，OpenCode 共用偏好 | TestOpenCodeSharedLoad 实测两个在用线程合计 2，TestBotModelAllocation 主控前后固定，十次分配按每组三个占用，普通游标为 0 | 分配通过，未计真实模型耗时和 Token |
| AGX-06 · 原生线程 | 同上 | 五来源同步、本地移除、按通道恢复 | TestSyncedSessionManagement、TestAgyHistory、TestImportHistory，旧记录跨版保留。ZCode 另见下文 | 通过，真实登录及企业项目待验 |
| AGX-07 · 权限 | 同上 | 保存产品默认值，单次回复绑定来源 | 旧库五项权限原值回读，Codex 问题与许可、ZCode 原线程切换、DSH 预设沿用各自执行器 | 回环通过 |
| AGX-08 · 主控与执行 | 同上 | 依据角色和安装选择通道 | TestBotSelectedTransport、TestCodexConversation 的派发与唤醒，OpenCode、DSH、ZCode 的独立执行回执 | 回环通过，十单端到端另验 |
| AGX-09 · 原生工具 | 同上 | 作用域与授权修订保持原规则 | TestNativeExtensionWorktrees、TestBotNativeGrants、TestDshController、TestAgyHandshake。Codex 回环查询 list_tickets，DSH 核对可见集合 | 未访问真实业务 MCP |
| AGX-10 · 中性样例 | 4e47165 → 8b5370f | 注册前五产品六通道 | TestAdditionalACP 发现、设为默认、首发增量、关闭重开、原线程 sample-thread 续聊，六产品七通道 | 新增 4，既有修改、删除、改名各 0。默认重建为五产品六通道 |

### Windows 编译与界面对比

[首次 Windows 构建](https://github.com/tppioneer/Argus/actions/runs/52871694257) 发现 Go 包内类型 registry 与 Windows 专用的注册表包同名。将内部类型改为 agentRegistry，目录字段和运行路径保持一致。已用 GOOS=windows、GOARCH=amd64、CGO_ENABLED=0 运行 `go test -mod=readonly -c -o live.test.exe ./internal/live` 核对目标平台编译，并用 production 标记完成 Windows x64 GUI 客户端交叉编译。首次构建未发布。

另用临时 Chromium 组件页加载 62be205 和 .217 的 AgentHistory、相同的构建样式与合成安装列表。新版通过 LiveDirectory 读取 Go 导出的实际目录快照。1340 × 836、浅色和深色两个主题的接入列表分别与基线 PNG 逐字节相同。两版均能切换模型目录、轮询池并进入 OpenCode 详情。独立构建另显示第六项 Sample ACP 且可进入详情。该比较覆盖设置内容区域，Windows 完整窗口与登录态另验。

### 重现与证据范围

- 在 .216 代码与候选版分别执行前端 npm ci、npm run verify 及根目录 `go test -mod=readonly -count=1 ./...`。默认 Go 测试通过。另行执行[独立构建步骤](../../../docs/153-agent-extensibility.md)。默认 go list 排除样例包，未新增数据库迁移。
- 升级演练使用临时 Go overlay 分两次运行 TestSyncedSessionManagement 的造数和回读段。旧版写入 codex、opencode-acp、dsh、agy、zcode 三类合成记录各一份，处理归档、还原、置顶、重命名及移除。新版打开同一路径，核对五个已移除绑定、重新扫描后保留的五行与五个工作台候选、五个默认权限、OpenCode 通道和模型、Bot 记录。没有读取用户数据。仓库内 TestLiveProfileUpgradeAndRestore 和 TestBotV12Upgrade 另核对旧结构与备份回读。
- 使用临时 HOME 和各自的 ARGUS_TEST_CODEX、ARGUS_TEST_OPENCODE、ARGUS_TEST_DSH_BIN、ARGUS_TEST_AGY、ARGUS_TEST_ZCODE、ARGUS_TEST_ZCODE_DESKTOP 指向对应已安装程序，按上表测试名运行 `go test -mod=readonly -count=1 -v -run '^Test名称$' ./internal/live`。未设置程序路径时部分用例会跳过，需检查逐项 PASS。Antigravity 真实 CLI 完成普通和执行者握手，消息、历史使用协议夹具。
- ZCode 独立 CLI 和桌面运行时分开启动。桌面路径以 Node 24 加载上游 4.2.0 zcode.cjs，使用临时配置和本地模型。首次错误指定独立 CLI 的桌面运行结果作废，运行时并行构建时一次未获取模型。独立复测 TestZCodeDesktop 通过，收到首段后放行队列、原生停止、回读 13 条，另一临时配置同步、改名、重启并在原线程续聊后共 15 条。不能据此确认 Windows Electron 登录凭据桥接。
- Windows 流水线及附件以 [Actions](https://github.com/tppioneer/Argus/actions/workflows/contracts.yml) 对应版本为准。后续现场补充同尺寸截图、用户授权下的安装路径、原生登录与真实模型、十单并发三的任务耗时与 Token。未把回环用量当作真实用量。

- 仅编写和运行主流程单测。护栏始终保持默认关闭，不切换、不模拟、不做护栏场景测试或边界单测。Codex 验证只用 CLI 0.179.0，产品继续动态检测。
- 区分静态审查、Mock、协议回环、Windows 客户端、真实账号与外部服务。每项附命令或操作、结果与脱敏证据。当前未支持的能力注明依据，环境或账号缺失登记待验，不能写成通过。
- 每项合入要求对应主流程通过且无未解释差异。涉及现场能力但证据不足时保留原实现和待验项，禁止据此撤掉旧路径。六通道证据、升级回读、样例差异与接入说明齐备后才可宣布 AGX 完成。
