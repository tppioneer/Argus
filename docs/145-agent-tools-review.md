# PR #87 · 五款 Agent 的原生扩展管理

[需求原稿](https://github.com/tppioneer/Argus/blob/3ef7b049d77c121ebaf9193fa59bbd1df9431e6c/docs/proposals/agent-tools-sync.md) · [受审 main · Windows .186](https://github.com/tppioneer/Argus/tree/61d817fdf66517a5a599e3679745a8bc89cb7947) · [路线](02-roadmap.md#agent-tools) · [OpenSpec](../openspec/changes/manage-agent-tools/design.md) · [验收](../openspec/changes/manage-agent-tools/verification.md)

**决策**　「设置 → 工具与技能」统一发现、安装、维护和复查。安装到目标 Agent 后，退出 Argus 仍可在原生客户端使用。用户选择的范围直接影响该 Agent，也可能影响读取同一路径的其他客户端。用这条原则取代原稿中的普通会话分配逻辑。保留原生历史一致性校验、整窗设置中心和 [R6](63-my-bot-architecture.md#agent-tools)。

**证据边界**　下表根据上游公开文档与源码整理，命令是后续适配候选，不代表当前 .186 已接入或本次已实测。使用本机实际可执行文件、版本、账户、配置根和原生回读结果判定。`~` 指当前 Windows 用户目录，项目路径相对实际项目或工作树，用户自定义位置优先。不能从产品名、网页示例或协议握手推断本机写入能力。

## 五款产品分别如何安装

| 目标与实例 | MCP 原生路径 | Skill 的优先落点 | 插件与市场 | Argus 必须核对 |
| --- | --- | --- | --- | --- |
| Codex CLI / App Server | 全局优先 `codex mcp add`，用 `list/get` 回读。默认用户文件 `~/.codex/config.toml`。可信项目可读 `.codex/config.toml`，没有已证实的项目写入入口时给原生说明 | 用户 `~/.agents/skills`，项目 `.agents/skills`。按 CWD 到仓库根发现，显示共享影响 | 先查 `codex plugin marketplace` 与 `plugin list`，支持时 `codex plugin add 名称@市场` | 官方 add 可按名设置条目，先比对重名。按 threadId 读取全部状态页，`skills/list` 及变更后重查。新建与原线程分别取证 |
| ZCode 桌面内置 / 独立 CLI | 优先桌面「MCP」原生新建或导入。用户 `~/.zcode/cli/config.json`、项目 `.zcode/config.json`。同层有任意原生服务器时，`.agents/mcp.json` 整层会被忽略 | 用户 `~/.zcode/skills`，项目 `.zcode/skills`，兼容 `.agents/skills`。可用原生导入或完整复制 | 官方、社区、个人市场，原生插件页管理，支持的市场源先单独确认 | 内置版不要求另装 CLI。写入前对照整层，包括可能消失的服务。`mcp/list` 显式 `mode=status`，实际运行另查。保留插件、项目信任与登录桥接 |
| OpenCode ACP / run JSON | 现行文档中 `opencode mcp add` 默认项目，用户级须 `--global`。按本机帮助确认参数或交互方式。`mcp list` 可能连接，单列显式检查 | 用户 `~/.config/opencode/skills`，项目 `.opencode/skills`，另查兼容的 `.agents/skills` | 版本允许时 `opencode plugin add/list`，按 npm、Git 或原生本地插件规则管理 | 1.x、2.x 分开探测，禁止将 ACP 临时注册当持久安装。run 与 ACP 分别核实可见性，保持既有线程通道 |
| DeepSeek Harness / DSH | 看实际 profile 是否挂载 MCP Manager。Web 或 Desktop 用 Settings 逐项管理。ACP 需单独验证所用 profile。禁止整表修改 `cordis.patch.yml` 的 `servers` | 启用 skill-filesystem 时用户 `<dshHome>/skills`，项目 `.dsh/skills`，另查 agentsHome、项目 `.agents/skills` 和自定义根 | 由当前 profile 的 Plugins / Plugin Manager 安装或管理 bundle。Web 控制面与 CLI 能力分列 | 核对 DSH_HOME、preset、插件加载与同名优先级。用户环境与临时探测目录不可混用。DSH 支持的单文件技能不自动转换成跨端技能 |
| Antigravity CLI / agy ACP | 已支持版本用 `agy mcp add/list/enable/disable/remove`。用户 `~/.gemini/config/mcp_config.json`。工作区 `.agents/mcp_config.json` 必须核对 CLI/ACP 支持，不能由 IDE 文档推断写入 | 用户优先 `~/.gemini/config/skills`，兼容 `~/.agents/skills`。项目 `.agents/skills` | 原生市场或 `agy plugin install/list`，识别市场来源和组织限制 | 区分 CLI、App、IDE 和 ACP 实际目录。add 可更新同名项。登录和模型可见不证明工具已加载。禁止复制凭据或借用缓存目录 |

**优先级与影响范围**　同一产品多个安装可能共享用户目录。先按实例识别，再按实际物理目标合并操作。只选 ZCode 时优先使用专属原生目录。只选 Codex 而目标为共享根时，应列出可能同时读取的 ZCode、OpenCode、DSH、Antigravity 等实测候选，并提示还有未检测的读取者。用户不接受共享影响时可改选已验证的专属路径或取消。指定项目不支持时不得自动升级为全局。

**可用性标签**　直接安装要求可信原生管理接口或经过验证的目录复制。原生引导提供准确入口和返回后复查。智能协助需要合格执行者和用户另行授权。仅发现说明能读到的范围和缺少的证据。工具清单与技能引用能力独立于安装方式。

## 市场、发行方式与安装责任

| 来源 | 发现方法 | 落地方式 |
| --- | --- | --- |
| [MCP Registry](https://registry.modelcontextprotocol.io/docs) | 读取 [包及远程服务描述](https://github.com/modelcontextprotocol/registry/blob/main/pkg/model/types.go)，列出发布者、版本、传输、参数、依赖和来源 | 选择一个发行方式。远程地址直接原生注册。stdio 按说明选择固定版本的按需启动或显式安装后注册。登记不会自动授信 |
| [skills.sh 与 Skills CLI](https://github.com/vercel-labs/skills/blob/main/docs/commands.md) | 优先有明确契约的公开检索或已核实的 CLI，支持 GitHub、指定子目录和本地包 | 对照[第三方目录表](https://github.com/vercel-labs/skills/blob/main/docs/agents.md)和原端实际目录。CLI 默认项目级且可能链接共享副本，按目标显式选范围及复制方式。不可依赖 Argus 临时缓存 |
| 各 Agent 原生插件市场 | 选择已有市场，独立确认是否添加第三方源。无稳定接口时打开原端页面 | 原生安装和升级，保留插件对 MCP、技能和钩子的所有权。仅按原生机制启停、卸载 |
| 用户提供的 URL、JSON、npm / PyPI 包、GitHub、目录、ZIP 或安装说明 | 先辨识类型和目标。将服务端点、安装文档和软件下载地址分开 | 可确定的优先原生操作。非标准流程可复制提示词或发起普通安装会话，禁止自动执行网页指令 |

## 已有实现与改造位置

| 复用 | 本轮改造 |
| --- | --- |
| [安装清单](../internal/agent/capabilities.go)、[能力检查](../internal/live/inspect.go)、[安装选择](109-agent-selection.md) | 区分协议连接能力与用户级、项目级安装能力。安装目标不能随模型轮询替换 |
| [设置框架](../frontend/src/ui/SettingsFrame.tsx)、[设置内容](../frontend/src/ui/LiveSettings.tsx)、[普通输入](../frontend/src/ui/ComposerDraft.tsx) | 整窗导航、工具发现、安装预览、部分结果及原生引用。普通聊天不加载 Argus 的第二套配置 |
| [Codex](../internal/live/protocol.go)、[ZCode](../internal/live/zcode.go)、[ACP](../internal/live/acp.go)、[DSH](../internal/live/native_dsh.go)、[agy](../internal/live/native_agy.go) | 保留独立进程和原生会话校验。观察已有运行回执，按版本核实 ACP 必需空列表的实际语义。不能证明时提示当前通道受限 |
| [预热](../internal/live/preparation.go)、[续聊](../internal/live/resume_send.go)、[存储](07-storage.md#agent-tools) | 预热不触发安装或新增连接探测。新增原生清单缓存、变更记录、安装复查及可选备份索引 |
| [Bot 端点](../internal/live/bot_mcp.go)、[执行者](../internal/live/worker_acp.go) | 原生安装不授予 Bot 权限，主控继续核验唯一内置服务。聚合查询按新版 R6 执行，主控不承担安装 |

## 可追溯资料

- Codex [MCP](https://developers.openai.com/codex/mcp/)、[技能](https://developers.openai.com/codex/skills/)、[插件命令](https://github.com/openai/codex/blob/main/codex-rs/cli/src/plugin_cmd.rs)、[服务命令](https://github.com/openai/codex/blob/main/codex-rs/cli/src/mcp_cmd.rs)。
- ZCode [MCP 配置优先级](https://zcode.z.ai/cn/docs/mcp-services)、[技能](https://zcode.z.ai/cn/docs/skill)、[插件](https://zcode.z.ai/cn/docs/plugin)、[插件服务合并](https://github.com/zai-org/ZCode/blob/main/docs/plugin-mcp-session-runtime-merge.md)。
- OpenCode [MCP](https://opencode.ai/docs/mcp-servers/)、[技能](https://opencode.ai/docs/skills/)、[插件](https://opencode.ai/docs/plugins/)。[1.19.6 ACP](https://github.com/anomalyco/opencode/blob/v1.19.6/packages/opencode/src/acp/service.ts#L1010-L1055) 注册可忽略错误，建会话成功不能证明可用。
- DSH [MCP Manager](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/mcp/mcp-manager/README.md)、[文件技能](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/skill/skill-filesystem/README.md)、[插件管理](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/boot/plugin-manager/README.md)。
- Antigravity [MCP](https://antigravity.google/docs/mcp/)、[技能](https://antigravity.google/docs/skills/)、[插件](https://antigravity.google/docs/plugins/)。
- 借鉴 [Orca 的结果复核](https://github.com/stablyai/orca/blob/main/src/main/skills/install/skill-installation.ts)和 [CC Switch 的市场发现](https://github.com/farion1231/cc-switch/blob/main/README_ZH.md)。[T3 Code](https://github.com/pingdotgg/t3code/blob/main/docs/user/tools.md) 的会话交付与统一网关留作对照。PR 内临时线程与列表实验只作风险线索，不能代替 Windows 实机结果。
