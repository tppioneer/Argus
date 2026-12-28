# Argus · Windows 客户端

**[Windows 客户端下载 · GitHub Releases](https://github.com/tppioneer/Argus/releases)**　选择标有 **Pre-release** 的体验版，展开 Assets。正式版须经产品负责人确认。

[ZC-12 体验版 0.6.0.163](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.163) · [安装程序 EXE](https://github.com/tppioneer/Argus/releases/download/v0.6.0.163/Argus-Setup-Windows-x64.exe) · [免安装 ZIP](https://github.com/tppioneer/Argus/releases/download/v0.6.0.163/Argus-Windows-x64.zip) · [现场验收包](https://github.com/tppioneer/Argus/releases/download/v0.6.0.163/Argus-Device-Check.zip) · [SHA-256](https://github.com/tppioneer/Argus/releases/download/v0.6.0.163/SHA256SUMS.txt)

**[已同步的 ZCode 会话](docs/143-zcode-linked-history.md)**　直接打开已有关联并刷新历史。按原线程核对工作目录与当前对话分支，分别提示归档、来源变化和进程占用。

**[ZCode 会话恢复](docs/142-zcode-recovery.md)**　续聊前核对占用和原生输入队列。收到桌面凭据请求时继续等待原生结果，避免误中断自定义模型对话。

**[五款 Agent 会话权限](docs/141-agent-session-access.md)**　在普通对话输入框下方选择权限并查看授权详情。Codex 和 ZCode 使用原生线程策略，Antigravity 按实际能力提供模式，OpenCode ACP 支持会话内自动审批，DSH 使用独立进程预设。

**[同步会话管理](docs/139-synced-session-management.md)**　会话尚未打开也可在菜单选择「从 Argus 移除」。原端已确认归档的会话可在「归档与回收 → 已归档」中管理。

**[原生授权与 Bot 管理](docs/138-native-permissions.md)**　普通会话和子任务沿用 Agent 原生权限。仅分析是任务要求，不提供额外只读隔离。可在「我的 Bot」卡片菜单调整并发、删除空闲 Bot。

**[ZCode 桌面版](docs/137-zcode-desktop.md)**　在「设置 → Agent 与模型」重新检测，选择桌面版或指定 ZCode.exe。普通会话复用桌面模型与原生历史，无需另装 CLI。Bot 任务单独保存。

**[我的 Bot · 按任务授权与自主执行](docs/136-bot-delivery.md)**　在项目 Bot 的分工卡片点「核对授权」，选择「只分析」或「修复并验证」。后者使用独立 Git 工作树，可指定验证后保留、本地提交、推送或创建 MR。项目测试需要本地 Docker Linux 容器及已有镜像。Antigravity 当前只接入分析。企业 MR 需要本机支持 `git mr`。

[续聊性能与测量](docs/134-live-chat-latency.md) · [侧边栏 V3](docs/133-sidebar-v3.md) · [工作台卡片列表](docs/132-board-gallery.md) · [工作台 V3 · 多会话观察与集中处理](docs/131-workbench-delivery.md) · [五款 Agent 的状态来源](docs/130-board-status.md)

[PERF-01–02 · 长会话输入优化](docs/128-long-chat-input.md) · [SYNC-01–07 · 从 Agent 同步项目](docs/127-project-subscriptions.md) · [FIX-48 · 项目同步、归档、工作台与 Bot](docs/125-project-sync.md) · [Code signing policy · 未签名，申请准备中](docs/126-signing-preparation.md)

[BV5-17 · Bot 主窗口 Markdown 回复](docs/124-bot-markdown.md)

[FIX-36 · Bot 单项分析与回执核对](docs/123-bot-analysis.md)

[全局菜单设计准则](docs/04-frontend.md#menu-guidelines) · [FIX-35 运行图与验收](docs/122-global-menus.md)

[我的 Bot 内置 MCP · 七版运行图与验收记录](docs/121-bot-mcp-delivery.md)　主控可在对话中提议分工和派发只读分析，子任务交回结果后自动汇总。修改、测试和交付仍须核对授权。

[我的 Bot V5 · 8 项 Windows 对照与 25 张模拟界面](docs/119-bot-v5-acceptance.md) · [架构](docs/63-my-bot-architecture.md) · [验证记录](docs/118-bot-v5-delivery.md)

**[工作区与附件](docs/116-workbench-controls.md)**　新会话在模型后选择 worktree。我的 Bot 可用「＋」预览和发送多份材料。取消主会话手动单文件提案入口，保留已有审批。

**[五款 Agent 原线程选模](docs/115-session-models.md)**　设置 → Agent 与模型中配置各自的轮询池。已有空闲会话可在输入框选择指定模型或自动轮询，下次主动发送生效。DSH 和 ZCode 按原会话提供的模型目录切换。

**[会话与工作台](docs/114-workbench.md)**　支持在原线程切换模型或自动轮询。长对话可从左侧刻度跳转到提问。项目编辑与新建共用文件夹选择器。

**[Antigravity 自动接入](docs/113-agent-setup.md)**　首次检测自动准备专用配置并复用现有登录。在「设置 → Agent 与模型」查看默认模型和可用清单。仅在提示需要登录时，复制命令到终端授权，再返回 Argus。

**[从 Agent 同步项目](docs/127-project-subscriptions.md)**　在本机工作区点击项目栏「＋」，选择「从 Agent 同步项目」或「打开本地项目」。项目页统一显示各来源的会话。点同步状态可立即刷新、暂停或调整范围。

**[工作台更新](docs/111-workbench-issues.md)**　新建项目可选择图标、填写名称及关联必填目录。聊天中点「＋」、拖入文件或粘贴截图，发送前可查看或移除。侧栏右键整理会话，可从「归档与回收」恢复。

Windows 10/11 x64 需要 WebView2 Runtime。安装版和免安装版均未签名，建议先用 PowerShell 的 `Get-FileHash` 核对文件。GitHub 自动生成的 Source code 压缩包只含源码。

[GA-02 · 升级和恢复](docs/103-profile-upgrade.md) · [本机 Agent 检测与使用](docs/60-agent-capabilities.md) · [REL-01 · 工单发布规则](docs/104-github-releases.md)

**GA-02**　安装版与免安装版共用本机用户资料。退出旧版后覆盖安装，或将便携包解压到新目录再运行。.75 升到 .76 无需转换数据库。[备份与恢复说明](docs/21-windows-release.md#从升级前快照恢复)

[历史安装包与校验文件](https://github.com/tppioneer/Argus/tree/release-archive/releases) · [归档说明与浅克隆](docs/106-release-archive.md)

**上一轮升级**　[.74 完整 V0.9.1](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.74/Argus-Setup-Windows-x64.zip) 包含 [并发报告](docs/99-live-report.md)、[任务阅读](docs/100-task-markdown.md) 和 [Node 分项与集成验证](docs/101-scoped-verification.md)。.75 增加项目和会话整理及跨项目搜索，自动备份并升级本机会话库到 v10。若需分开体验，请先安装 .74 再升级到 .75。

**体验入口**　从标题栏点「Mock 体验」。[九页截图指南](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.42/Argus-Mock-UI.pdf) · [演练与验收](docs/69-mock-ui.md)。产品负责人已确认体验通过。

**本机工作区**　标题栏选择「使用 Codex」，添加本地项目后从「我的 Bot」开始。确认拆单计划后查看各子会话、执行记录和分支交付。设置中检测可用的本机 CLI，核对方案时可逐项选择执行者。各程序的模型、工具权限和实测范围见[联验记录](docs/97-mixed-execution.md)。企业 MR 命令仍需现场核对。下方早期 Mock 版本记录只描述模拟工作区。

[12 项工单与验证范围](docs/82-task-integration.md) · [版本计划](docs/02-roadmap.md#当前工作范围) · [我的 Bot 架构](docs/63-my-bot-architecture.md) · [安装与校验](docs/21-windows-release.md)

[LIVE-07 · 受控修改](docs/67-controlled-edits.md) · [LIVE-06 · 真实提问](docs/66-live-decisions.md) · [LIVE-05 · 项目工作台](docs/65-live-workbench.md)　选择「使用 Codex」，从本地项目或默认目录开始对话。

**[AG-14–17 · 本机 Agent 与模型](docs/110-agent-experience.md)**　「设置 → Agent 与模型」分为接入、模型目录与轮询池。进入产品详情可调整启用项和默认模型，展开「安装与诊断」可核验版本与路径。新会话和 Bot 按产品独立轮询。体验版附 Windows 实拍与 viewshot-v2 对照。

**[AG-13 · 多版本选择](docs/109-agent-selection.md)**　在「设置 → Agent 与模型」打开版本菜单，可查看各安装的路径、版本和可用状态。重新检测时按手动指定、终端默认和其他安装的顺序选用首个兼容程序。支持直接选择官方 x64 独立包的原文件名。

**[AG-12 · 设置与本机检测](docs/107-settings-discovery.md)**　在「设置 → Agent 与模型」重新检测 Codex。自定义安装可点「指定 CLI 路径」，选择可信的 `codex.exe` 或 npm 的 `codex.cmd`、`codex.ps1`。不用重新登录。已有会话继续绑定原程序。

**[AG-11 · 安装指引](docs/105-agent-install.md)**　在首次接入页点「安装指引」，或前往「设置 → Agent 与模型」，复制 Codex、OpenCode、DeepSeek Harness、Antigravity、ZCode 的安装提示词。Codex 会优先复用已有 CLI，提示词不再锁定版本。

**R03 · 只读对话兼容本机 MCP**　0.6.0.36 在 Argus 会话内禁用 MCP，保留其他客户端配置。旧版被拦截的首条消息需新建会话后手动发送。[原因与重试步骤](docs/61-codex-mcp-isolation.md)

**R02 · 本机 Agent 能力**　0.6.0.35 自动检测已安装的 Codex CLI。设置中心可查看版本、来源、路径和可用操作。引导、中断与历史读取按协议和实际连接状态适配。[设计与验收](docs/60-agent-capabilities.md)

**R01 · Codex 只读对话**　标题栏选择「使用 Codex」，核对原生程序、默认目录和账号后发送。请使用已登录且支持只读对话的本机 Codex CLI。每个活跃会话使用独立进程。支持流式文本、排队、当前轮引导、停止及原线程续聊。[使用方法、权限与验证范围](docs/59-codex-live.md)

**Q35 · 启动和恢复**　0.6.0.33 安装版和便携版。Windows 在打开 SQLite 前后分别提供恢复提示，工作台恢复失败可重新加载或退出。[设计和验证](docs/58-startup-recovery.md)

**Q34 · 实机复验**　[Windows 现场验收包](https://github.com/tppioneer/Argus/releases/download/v0.6.0.163/Argus-Device-Check.zip)与便携版使用同一份主程序。用于独立测试账户下的输入法及显示缩放检查。[说明和校验值](docs/57-device-release.md)

**Q33 · Windows 升级和恢复**　0.6.0.32 安装版和便携版。使用含偏好与完整会话的旧版样例核对迁移和从快照重开。[设计与验收](docs/56-upgrade-profile.md)

**Q32 · 会话整理**　0.6.0.31 安装版和便携版。点会话标题可置顶、改名、移至其他项目列表、移回历史或归档。移动后保留原工作项目。[设计与验收](docs/55-session-menu.md)

**Q31 · 项目与搜索**　0.6.0.30 安装版和便携版。支持自定义图标和模拟路径，整理侧栏，按项目、分支、消息或报告查找原会话。[设计与验收](docs/54-project-catalog.md)

**Q30 · 统一设置中心**　0.6.0.29 安装版和便携版。支持搜索、主题预览、默认应用、提醒、轮询池、历史和工作树偏好。编辑后统一保存或取消。[设计与验收](docs/53-settings-center.md)

**Q29 · 富文本回复**　0.6.0.28 安装版和便携版。展开工作摘要和工具详情，在一条回复内切换图表、代码、图片及流程图。[设计与验收](docs/52-rich-results.md)

**Q28 · 聊天链接**　0.6.0.27 安装版和便携版。显示本机与局域网地址、Markdown 目标和消息附带的脚本。保存默认工具后可在原会话模拟打开。[设计与验收](docs/51-chat-links.md)

**Q27 · 快捷提交**　0.6.0.26 安装版和便携版。支持只保存配置、选择或输入目标分支、预览提示词，再向当前会话模拟发送。[设计与验收](docs/50-quick-submit.md)

**Q26 · 查阅归档**　0.6.0.25 安装版和便携版。从归档列表搜索原分支，查看会话、报告、差异与验证输出，可单独或批量恢复。[设计与验收](docs/49-archive-reader.md)

**Q25 · 回收前复核**　0.6.0.24 安装版和便携版。归档前核对独立工作区、分支与保留原因。恢复会话时标明工作区是保留还是新建。[设计与验收](docs/48-cleanup-review.md)

**Q24 · 套餐额度暂停**　0.6.0.23 安装版和便携版。模拟套餐暂停时可写草稿、查看变更或切换 Agent。恢复后手动发送。[设计与验收](docs/47-plan-pause.md)

**Q23 · 交接回看**　0.6.0.22 安装版和便携版。从新交接卡回看原会话、当时的文件差异和验证状态，返回接手线程继续对话。[设计与验收](docs/46-handoff-history.md)

**Q22 · 跨 Agent 交接**　0.6.0.21 安装版和便携版。切换 Agent 时可选择已有空闲会话，附上备注并保留已确认的业务选择。独立工作区交接继续隔离。[设计与验收](docs/45-session-handoff.md)

**Q21 · 独立工作区**　0.6.0.20 安装版和便携版。新建自动轮询会话时可选择独立的模拟分支和目录。模型占用、命令许可和重开后保留工作区信息。[设计与验收](docs/44-session-worktree.md)

**Q20 · 独立会话分配**　0.6.0.19 安装版和便携版。自动轮询的首条任务可预览并确认模型，运行时可在标题栏查看和释放占用。固定模型仍按 Enter 发送。[设计与验收](docs/43-session-allocation.md)

**Q19 · 独立轮询池**　0.6.0.18 安装版和便携版。接入模拟 OpenCode 后可分别设置两个 Agent 的模型和并发数。新会话和 Bot 均可选择自动轮询。[设计与验收](docs/42-agent-pools.md)

**Q18 · 分步派发**　0.6.0.17 安装版和便携版。问题标题缺少项目时，可以先派发其他项。待选标题保留在原批次，重开后可在对话或后台任务中补选项目。[设计与验收](docs/41-bot-project.md)

**Q17 · 外来报告**　0.6.0.16 安装版和便携版。Bot 支持 Windows 带引号的报告路径。同名外来报告需要单独指定项目，新建独立会话，修改前需确认新方案。Mock 仅读取工作台快照。[设计与核对记录](docs/40-external-reports.md)

**Q16 · Bot 结果汇总**　0.6.0.15 安装版和便携版。在批次里展开单项变更与测试，点击「查看全部结果」可核对 results.md。只预览，不生成文件。[设计和验证](docs/39-bot-results.md)

**Q15 · Bot 报告**　0.6.0.14 安装版和便携版。支持从不同来源会话勾选报告，派发前预览原文，也可以在任务进度里按批次翻页。审批仍在来源会话或待处理中进行。[设计与实拍](docs/38-bot-reports.md)

**Q14 · 离线验收**　[Windows 实机检查工具与记录](docs/37-device-check.md)使用原版 0.6.0.13，单独保留测试数据。日常体验只需上方安装版或便携版。

**Q13 · 悬浮球位置**　0.6.0.13 安装版和便携版。小窗收起时，悬浮球避开提问与审批卡。展开时按钮留在指针下方，正文和输入框宽度保持不变。[设计与验收](docs/36-wheel-clearance.md)

**Q12 · Windows 原生尺寸**　使用 0.6.0.12 实测三种大小的窗口，记录实际 DPI、控件坐标和 WebView2 合成输入。[12 组原生窗口记录](docs/35-native-display.md)

**Q11 · 补充要求与新版核对**　0.6.0.12 安装版和便携版。审批时可向原会话补充要求。新版标明移出或新增的文件，核对后才能批准。Mock 使用固定登录样例演示范围变化。[Windows 实拍与原型对照](docs/34-proposal-revision.md#windows-webview2-实拍与对照)

**Q10 · Bot 后台任务**　0.6.0.11 安装版和便携版。在 Bot 对话顶部打开「后台任务」，查看当前 Bot 的决定、清单与活动。默认在同一批积压至少两个决定时放慢新任务的自动派发。[Windows 实拍与原型对照](docs/33-bot-overview.md#windows-webview2-实拍与对照)

**Q09 · 按项目分组派发**　0.6.0.10 安装版和便携版。Bot 核对时可以为多条标题一起指定项目，没勾选的任务留在当前窗口草稿中。[交互与 Windows 原型对照](docs/32-bot-scope.md)

**Q08 · 专注提醒**　0.6.0.9 安装版和便携版。选择工作间隙提示或持续摘要，在文件中标记已查看，从待处理返回原行与草稿。[演练记录](docs/31-focus.md)。**首次启动会备份旧数据库并升级到版本 3。升级后请勿用旧客户端打开。** [升级和恢复说明](docs/21-windows-release.md)

**Q07 · 调度记录**　0.6.0.8 安装版和便携版。批量自动轮询时在 Bot 顶部查看分配过程，或从「设置 → Agent 与模型」查看全部记录。模型暂时受限时自动避开，名额已满则等待。[交互与验证](docs/30-pool-trace.md)

**Q06 · 历史会话续聊**　[0.6.0.7 安装与便携版](docs/21-windows-release.md)。打开历史会话，右侧预览和侧栏共享草稿。发送后移入项目，沿用原线程。[原型对照与 Windows 实拍](docs/29-history-preview.md#windows-webview2-实拍与对照)

**Q05 · 显示与输入验收**　[窗口缩放、中文输入与键盘记录](docs/27-display.md)。当次安装版和便携版均为 0.6.0.6，均使用 Mock，未签名。[安装、升级与校验](docs/21-windows-release.md)

**Q04 · 待处理核对**　便携版 0.6.0.6。决定的回执未送达时，待处理保留项目、会话和操作类型。重新连接后可核对原操作，不自动重发。[交互与验收](docs/26-reconciliation.md)

**Q03 · 重试与恢复**　便携版 0.6.0.5。报告生成中断后可直接重试生成，保留原问题、原答案与会话。原有分析重试独立保留。[浏览器恢复演练](docs/25-recovery.md)

**Q02 · 对话代码**　便携版 0.6.0.4。发送「这次涉及哪些代码文件？」点击 Hero.tsx 或 check-lcp.ps1，右侧显示含行号与高亮的只读正文。发送「查看登录代码文件」可看 Go 例子与仅路径提示。[设计和验收](docs/24-source-references.md)

**Q01 · 会话连续性**　0.6.0.3 起保留同一窗口内的草稿选区、工具展开状态和阅读位置。新增两个项目同时等待时的重启验收。[验证设计与记录](docs/23-continuity.md)

**M02 · Windows 交互预览**　文件版本 0.6.0.2。新增当前用户安装、覆盖升级和 SQLite 版本 1 迁移前备份。请先阅读[安装与恢复说明](docs/21-windows-release.md)。所有 Agent 行为仍由 Mock 驱动。

**V1.0 交互预览 · M01**　Windows 文件版本 0.6.0.1。支持创建模拟项目、按显示名称管理项目、跨项目搜索、自建 Bot 和编辑输入示例。真实 Agent 与 MCP 均未接入。

**V0.5.0-mock.1 · C01**　输入「展示登录流程图和代码示例」查看结构化回复。设置提供网页与 Markdown 的模拟打开方式。右侧悬浮球可交接 Agent、发送快捷提交提示词，Ctrl + 左键可重新配置。不会执行 Git。

**V0.4.0-mock.2 · H02**　侧栏底部按项目归档或恢复。仅可清理无更改的独立模拟工作区，默认仅归档。不会操作磁盘文件。

**V0.4.0-mock.1 · H01**　设置 → Agent 与模型 → 接入 OpenCode。可选索引模拟历史。同项目按来源筛选、预览、移入、置顶和移回，点击会话右侧浮动按钮交接到独立线程。所有 Agent 使用固定样例，不会扫描本机历史。

**V0.3.0-mock.1 · B02**　新建会话 → 模型 → 自动轮询，或在「我的 Bot」输入区选择「自动轮询」。先使用「设置 → Agent 与模型」控制模型池和同时分配数。任务按空闲模型推进，轮询派发的 Bot 子任务各有隔离的模拟分支和目录。所有调度都只处理模拟数据。

**V0.2.0-mock.2 · B01**　我的 Bot → 小汐。先接入模拟 Codex 并打开项目，再按标题分发，或选取已有会话的待审批报告。可在等待期间询问进度和追加任务。所有分析仍使用登录样例。不会读取用户文件、访问模型或替你批准。真实 V0.1 和正式 V0.2 尚未发布。

[T22 原生验收](https://github.com/tppioneer/Argus/actions/runs/50656279704) · 当前版本升级前会自动备份已有版本 1、2 的数据库。

**V0.1.0-mock.4 · T01–T22**　Windows x64 工作台支持常驻输入、流式回复、停止重试、待处理单选、排队和立即引导。只读问答后可生成版本化报告，核对并批准原会话模拟修复，再单独决定是否模拟运行验证。按修复轮次查看文件差异、只读代码和验证输出。队列、会话和偏好由 SQLite 保存，重启后待发队列需主动继续，输入草稿仅保留在当前窗口。

首版只围绕一个工作过程。用户选择本机 Codex 和项目，提出问题，回答追问，在原会话查看分析报告。用户决定是否修改，并单独决定是否运行验证命令。最后查看差异、代码和测试结果。界面偏好和本地记录采用 SQLite。Agent、仓库与命令使用模拟数据。

## 运行工作台

在安装有 WebView2 的 Windows x64 上，使用 PowerShell 从仓库根目录构建。需要 Go 1.26+ 和 Node.js 22.14+。

```powershell
./scripts/windows/build.ps1
./build/windows/Argus.exe
```

使用 PowerShell 7 运行 `./scripts/windows/package.ps1` 生成便携包与现场验收包，输出到 `build/packages/`。安装 Inno Setup 6 后运行 `./scripts/windows/installer.ps1`，安装程序输出到 `build/installer/`。工单提交到 main 后由 [Windows CI](https://github.com/tppioneer/Argus/actions/workflows/contracts.yml) 验收并发布体验版。新包不提交到 Git。

界面开发可在 frontend 下执行 `npm.cmd ci` 和 `npm.cmd run dev`，浏览器使用独立模拟存储，原生窗控仅在 Windows 客户端可用。

## 开发入口

[下载可编辑的 Excel 计划表](docs/Argus-V0.1-Plan.xlsx) · 对应 V0.1.0-mock.0，含工单状态、验收记录、需求与设计映射。后续变更以本目录中的 Markdown 文档为准。

| 开发材料 | 内容 |
| --- | --- |
| [01 · 需求与验收](docs/01-requirements.md) | R01–R12 与 31 条验收案例，区分提问、审批和单次命令授权 |
| [02 · 版本与工单](docs/02-roadmap.md) | 两轮、四个可验收增量、22 张顺序工单。后续版本至 V1.0 |
| [03 · 软件设计](docs/03-architecture.md) | 进程边界、实体身份、状态机、时序、幂等与重连 |
| [04 · 前端设计](docs/04-frontend.md) | Windows 客户区、组件、交互和键盘、冻结标注与新增状态 |
| [05 · 接口契约](docs/05-contract.md) | 3 个方法、29 种命令、2 种事件、错误与恢复策略 |
| [06 · 设计基线与分支](docs/06-baseline.md) | 固定提交与只读参考目录，开发和更新约定 |
| [07 · SQLite 与本地目录](docs/07-storage.md) | 用户目录、8 张表、1 个待处理视图、4 个宿主方法和迁移 |
| [08 · Windows 工作台](docs/08-workbench.md) | T01–T02 实现范围和窗口验收 |
| [09 · 项目与会话](docs/09-sessions.md) | T03–T06 交互、数据与 Windows 验收 |
| [10 · 对话与待处理](docs/10-conversation.md) | T07–T09 常驻输入、排队、引导与原会话答题 |
| [11 · Mock 验收](docs/11-mock-acceptance.md) | T10 键盘、窗口和待处理焦点，T11 SQLite 重启验收设计 |
| [12 · 回执与决定](docs/12-decisions.md) | 操作确认、同步游标与只读核对 |
| [13 · 变更与验证](docs/13-results.md) | 修复记录、文件范围、测试输出与会话只读代码 |
| [14 · Windows 验收](docs/14-desktop-journey.md) | 方案、命令、两项目、窄窗口代码预览与重启步骤 |
| [15 · 交付核对](docs/15-acceptance.md) | T22 干净构建、共享桌面交互验收和 31 条证据 |
| [16 · 默认 Bot](docs/16-bot.md) | B01 串行分发、原会话和进度收集 |
| [17 · 自动轮询](docs/17-scheduling.md) | B02 新建、分发、隔离与暂停恢复 |
| [18 · 来源和交接](docs/18-history.md) | H01–H02 模拟历史、交接、归档和回收 |
| [19 · 消息和会话操作](docs/19-messages.md) | 结构化示例、模拟打开与快捷提交 |
| [20 · 工作台预览](docs/20-preview.md) | 搜索、模拟项目与自建 Bot |
| [21 · Windows 安装和恢复](docs/21-windows-release.md) | 安装、覆盖升级、卸载保留及 SQLite 迁移备份 |
| [22 · 模拟版交付记录](docs/22-mock-delivery.md) | 试用路径、提交、实拍和未完成范围 |
| [23 · 会话连续性](docs/23-continuity.md) | 双请求、滚动与选区 |
| [24 · 对话代码](docs/24-source-references.md) | 消息来源与右侧只读页 |
| [25 · 恢复演练](docs/25-recovery.md) | 独立重试报告与恢复 |
| [26 · 待处理核对](docs/26-reconciliation.md) | 按来源核对回执 |
| [27 · 显示与输入](docs/27-display.md) | 中文组合输入、缩放与文字状态 |
| [28 · 交付复估](docs/28-mock-review.md) | 剩余实机验收、正式 V0.1 工程量与后续依赖 |
| [29 · 历史续聊](docs/29-history-preview.md) | 右侧预览、发送后移入、原线程恢复 |
| [30 · 调度记录](docs/30-pool-trace.md) | 分配依据、受限等待和恢复 |
| [31 · 专注提醒](docs/31-focus.md) | 代码标记、工作间隙、待处理回跳 |
| [独立进程 OpenSpec](openspec/changes/add-windows-codex-runtime/proposal.md) | 调研与[Windows 能力复核](openspec/changes/add-windows-codex-runtime/windows-evidence.md)，未启用真实进程 |
| [159 个原型的版本归属](docs/screen-map.md) | 首版参考 39 个画面的局部，其余功能按依赖分期 |
| [接口类型](frontend/src/contracts/argus.ts) · [示例记录](frontend/examples/walkthrough.json) | 可直接联调用的命令、回执、事件与最终快照 |

## 运行开发样例

Windows PowerShell，Node.js 22.14 以上和 Go 1.26 以上。在仓库根目录执行。

```powershell
go mod download
go mod verify
cd frontend
npm.cmd ci
npm.cmd run verify
npm.cmd run demo
cd ..
go test -mod=readonly -count=1 ./...
```

`verify` 编译严格 TypeScript，运行内存服务和同步器用例，并与已存的 JSON 示例逐项比对。`demo` 在终端回放一条完整的模拟流程，无需 Codex、Go 或真实仓库。看到「2 项测试通过（模拟）」代表示例中的验证输出，工程自身的测试结果以 `verify` 为准。

Windows 目标架构为 Go + Wails v3、WebView2、React 和 TypeScript。Go 服务默认使用 `%USERPROFILE%\.argus\db\argus.db` 和 `%USERPROFILE%\.argus\log\argus.log`，主流程测试使用临时用户目录。桌面宿主另外提供独立的 Codex 只读对话入口。记录保存在同目录的 codex.db，凭据由本机 CLI 管理，未开放 Git 执行。设计图保留在 [design-v0.0.1](https://github.com/tppioneer/Argus/tree/design-v0.0.1)，本分支不包含原型图和便携演示。
