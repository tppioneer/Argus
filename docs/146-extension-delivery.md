# 工具与技能 · 实施与联验

[需求与范围](145-agent-tools-review.md) · [验收矩阵](../openspec/changes/manage-agent-tools/verification.md) · [版本构建](https://github.com/tppioneer/Argus/actions/workflows/contracts.yml)

以下记录按实现批次维护。每版执行前端 verify、Go 主流程与 OpenSpec 严格检查。Windows 构建由对应提交的 Actions 核实，原生客户端和外部账号证据另记。

## EXT-01 · 核对五款 Agent 原生扩展能力 · [0.6.0.187](release-notes/0.6.0.187.md)

按安装实例、通道和范围识别配置与技能根，增加按需核对命令能力的宿主接口。避免将协议握手或新版文档当作本机安装能力。

ListToolTargets(projectID) 静态发现，CheckToolTarget(projectID, targetID) 仅在临时目录用固定参数查版本和帮助。样例为用户范围 codex → config.toml、.agents/skills。Go 临时用户及项目覆盖六条通道。Linux CLI 取证包括 Codex 0.179.0 的 mcp add/get/list 和 plugin marketplace，OpenCode 1.19.6 的 mcp add 与 plugin <module>，ZCode 0.18.4 的 /mcp status，agy 1.6.2 的 mcp 管理及 plugin install，DSH 0.3.0-rc.4 的 profile。CLI 帮助不证明登录、写入或线程可用。Windows 原端待验。

## EXT-02 · 整窗设置与原生清单 · [0.6.0.188](release-notes/0.6.0.188.md)

设置导航切换至原窗口，工具与技能支持 MCP、技能与插件清单、项目范围和重新发现。保存偏好后留在当前页，返回时保留工作区草稿，区分静态配置与实际连接。

ReadNativeCatalog(projectID) 只读 TOML、JSON、JSONC 和 SKILL.md，未识别的 profile 交原端核对。Chromium 1340 × 836 实跑 Mock，从设置进入技能，切换深色并保存，返回核对页签和原项目。[运行截图](assets/extensions/settings.png)。Go 临时目录读取 Codex 服务及技能。

## EXT-03 · 原生安装预览与复查 · [0.6.0.189](release-notes/0.6.0.189.md)

支持按目标预览实际路径、版本、原端影响和同名冲突，操作记录可独立复查。确认绑定十分钟计划和清单指纹，重启后复查不自动重试。

PreviewNativeChange({Target, Project, Kind, Action, Name, Mode, Source}) → ConfirmNativeChange(ID, Revision)。每次只确认一个物理落点，可逐一处理多目标。ReadNativeOperation(target) → RecheckNativeChange(target, ID)。Go 主流程使用 ZCode 临时配置，登记、关闭数据库、原端添加、重新打开核对同名项。此版真实端仅原端引导，Mock 独立模拟。

## EXT-04 · Codex MCP 原生注册 · [0.6.0.190](release-notes/0.6.0.190.md)

支持 HTTPS、固定版本 npx、受限 JSON 导入及 npm 预装后通过 Codex CLI 注册。回读实际传输定义，分开提示注册、认证和线程连接。

仅用户级且帮助实证 mcp add/get 才直装。npm 模式用本机 npm-cli.js 独立目录、禁安装脚本、核对单一入口，其他情况保留原端引导。TestNativeCodexRegistration 使用官方 0.179.0 和临时 CODEX_HOME 完成两次注册、get 及静态复查。另在命令行验证 npx 注册。Windows 软件包下载、OAuth、新建与恢复的实际 MCP 调用待验。

## EXT-05 · ZCode 桌面与独立版原生引导 · [0.6.0.191](release-notes/0.6.0.191.md)

区分 ZCode 桌面内置与独立 CLI，展示原生配置、兼容目录和插件选项。按层提示首个原生服务会遮蔽的兼容服务，提醒核对项目信任。

核对 ZCode config-loader.ts 中 mcp.servers 整层优先规则。临时文件主流程同时读取原生与兼容目录并标记遮蔽。原端添加后复查，不对 ZCode 直接写入。动态插件贡献、桌面授权和原线程实际连接仍由原端核实。

## EXT-06 · 工具市场与发行方式 · [0.6.0.192](release-notes/0.6.0.192.md)

支持 MCP Registry、skills.sh、GitHub 与本机插件清单检索，区分远程服务和软件包。浏览不会启动安装，离线缓存明确标出时间，额外参数或授权转原端核对。

SearchToolSources(market, q, target, project) 仅查询固定公开来源，最多缓存 32 组一小时。实际 HTTPS 查询 github 和 react 获得 Registry 与 skills.sh 响应，Go 样本验证双发行方式。未实测 Windows 代理、私有源或组织授权。

## EXT-07 · 完整技能目录安装 · [0.6.0.193](release-notes/0.6.0.193.md)

支持选择本机目录、ZIP 或公开 GitHub 子目录，预览技能资源、提交和共享影响。按内容核对后一次复制到原生根，再逐文件复核。隔离测试使用的 CODEX_HOME。

Go 临时目录包含 SKILL.md 及相对资源，一次安装后从 Codex、ZCode 两个目标回读。早期清单测试曾继承云端 CODEX_HOME 并生成 docs 示例配置，已核对清除，现显式使用 t.TempDir。仅复制完整目录，不创建链接。公开仓库使用 owner/repo#子目录，Windows 端加载和组织网络待验。

## EXT-08 · 原生插件与本机市场 · [0.6.0.194](release-notes/0.6.0.194.md)

从原端查询插件，Codex 支持单独添加本机市场、预览组件、安装并核对启用状态。插件附带技能和钩子保持原端归属，安装前重新核对来源及文件内容。

TestNativeCodexPlugin 使用官方 Codex 0.179.0 与自建本机市场，在临时目录依次添加 samples、发现并安装 demo@samples、读取 enabled。只直接安装可核对的本地来源，远程和组织策略由原端管理。

## EXT-09 · 三款 ACP 扩展核对与设置返回 · [0.6.0.195](release-notes/0.6.0.195.md)

接入 agy 用户级服务注册及回读，区分 OpenCode 两条通道和 DSH 三种 profile 的声明与运行状态。修复 Windows 设置子页切换后焦点丢失导致 Esc 无法返回的问题。

Go 样本读取三个原端清单。真实 agy 1.6.2 临时 HOME 通过 mcp add/list 核对 serverUrl。OpenCode 1.19.6 使用交互命令，DSH 通过 Manager 操作。隔离 ACP 不推断共享配置已加载。修复 .188 起 WebView2 切页后 Esc 未到达已卸载按钮的问题，CI 等待页面关闭或未保存提示再操作。

## EXT-10 · 脱敏提示与独立安装规划 · [0.6.0.196](release-notes/0.6.0.196.md)

支持只复制安装提示词，或选择 Codex 为其他 Agent 创建独立、只读、无工具的规划会话。规划与执行分离。只允许宿主执行原预览中经再次确认的步骤，模型输出仅供阅读。

BuildInstallPrompt(planID)、StartInstallSession(planID, executor)、ReadInstallAdvice(sessionID)。复用真实普通消息通道、隔离临时目录和只读握手。会话只规划一次，原端复查独立。Go 检查跨端提示与隔离标识。其他执行者仅支持复制，账号实测待验。

## EXT-11 · 会话工具与原生引用 · [0.6.0.197](release-notes/0.6.0.197.md)

普通对话显示连接报告的 MCP 状态，已核实能力的 Codex 在线程内支持 $ 和 / 查找技能、@ 引用相对路径。按线程、原生路径与内容核对标签，队列取出前重查。修复 Windows TEMP 短路径在技能安装时的误判。

ReadSessionTools 返回握手清单，SuggestReferences(sessionID, trigger, query) 使用原生 skills/list 和实际工作区。仅 schema 确认的引用按 skill 或 mention 投递，未验证命令不自动执行。Go 主流程核对来源及提交结构。离线、新建前和其他通道仅提供状态说明。Windows 和实际模型引用待验。

## EXT-12 · 按归属维护与还原原生扩展 · [0.6.0.198](release-notes/0.6.0.198.md)

已回读的技能支持备份更新、移除和有条件还原，Codex 和 agy 支持移除本次登记的服务，agy 可启停。按安装记录和当前指纹重新核对。清除市场缓存不会卸载工具，插件与外部管理的对象保留原端管理。

通过操作记录的 Previous 生成新的确认计划。技能备份放在技能根同级 .argus-skill-backups 下，保留原文件和依赖。TestSkillBackupRestore 在临时目录完成安装、移除、还原及原端回读。旧版无归属证据的记录不自动接管。

## EXT-13 · 五端原生清单与工作树联验 · [0.6.0.199](release-notes/0.6.0.199.md)

整窗设置的操作归入标题栏，补齐五端核对矩阵。核对工作树切换与原端目录变更后的刷新。

[六加二工作树及交互截图](147-extension-matrix.md)。Windows 原生账号联验未完成。

## EXT-14 · 主控只读查询与强制委派 · [0.6.0.200](release-notes/0.6.0.200.md)

Bot 主对话提供按工具授权的只读查询入口，支持单回合、限时使用和撤回。企业部署后可接入限定的 DTS 列表与详情。分离普通安装与主控许可。禁止查询结果直接触发派发或业务变更，自动汇总仅查看任务结果。

[接入约束与八项验收记录](148-bot-readonly.md)。本地 HTTPS 样本通过，企业服务待实测。

## EXT-02.1 · 从 Agent 详情筛选原生工具 · [0.6.0.201](release-notes/0.6.0.201.md)

从 Agent 详情直达工具与技能，自动按产品筛选，支持一键清除。同产品有多个原生安装实例时，明确选择本次安装目标。

[明暗主题与八进程联验](147-extension-matrix.md)。未改变原端配置。

## 发布核对

.188–.192 的 Windows 对话回放在设置页退出步骤未通过，.193–.196 受 Windows 短路径的主流程验证阻塞。CI 已跳过这些版本的发布，后续修正在 .195 和 .197。请使用后续通过 CI 的版本。开发者在旧提交运行测试时须将 CODEX_HOME 设为独立临时目录，.188–.192 的旧清单样例可能写入继承的用户目录，.193 起已在测试内部隔离。

## EXT-02.2 · 工作区与设置中心共享侧栏宽度 · [0.6.0.202](release-notes/0.6.0.202.md)

从设置或本地用户进入后可直接拖动侧栏边缘。松手保存至同一宽度，双击恢复自动布局。修复切换设置时宽度跳变和分隔条不可用。调整宽度保持工作区的折叠状态，其他偏好仍需单独确认。

Chromium 模拟宿主 1340 × 836。工作区 310 px → 设置 310 px → 拖至 334 px → 返回与个人资料均为 334 px。暂存 125% 缩放后拖至 322 逻辑像素，放弃缩放仍保留宽度。折叠后从设置调整至 302 px，返回仍折叠，展开后 302 px。双击回到自动 266 px。Windows 主流程增加两个入口与双向拖动复查。
