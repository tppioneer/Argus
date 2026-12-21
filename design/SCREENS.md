# Argus Windows · 182 个界面状态

按原型顺序编排。点首列打开原始 PNG，核对关键操作后的画面。编号含前导零、字母或前缀 B、F、S、P、C、H，与 [screens.json](screens.json) 的 `no` 一致。界面行为和反例见 [交互与验收](INTERACTIONS.md)。

在 `frontend` 中运行 `npm run dev`，将表中路径附在 Vite 输出的本地地址后。入口是演练起点，未必直达目标画面。相邻编号可以共用入口，也可以是不同批次或独立预设。按顺序走查时，在同一流程内保留上一步状态。

每个编号对应一份 [尺寸与组件标注](specs/README.md)，在 [设计索引](index.html) 点「查看标注」即可对照。S01–S05 和 P08 是原样保留的静态资料，标准版不启动这些场景。

**复现单图**　安装依赖和浏览器后，在 `frontend` 中先运行 `npm run build`，再运行 `npm run visual -- --id 07A`，把 `07A` 换为目标编号。追加 `--save` 可在 `frontend/test-results/visual/` 查看实际画面与差异图。每次改动源码后重新构建，测试使用 `dist` 内的产物。

所有数据均为演示样例。表中检测、分配、写入、检视和回收描述界面表达的业务结果，V0.0.1 未连接实际系统。

<a id="m01"></a>
## 01　首次接入 · 01–05

| 编号与截图 | 演练入口 | 操作或场景 | 核对结果 |
| --- | --- | --- | --- |
| [01 · 检测本机 Agent](screenshots/01-scan.png) | `/argus-modes.html#onboard` | 首次启动，观察检测中的状态 | 首次启动时，检查 Windows 的 PATH 和常用安装目录，列出可用工具。此时不读取项目文件。 |
| [02 · 选择接入对象](screenshots/02-connect.png) | `/argus-modes.html#onboard` | 等检测结束，勾选三张可用卡片 | 勾选 Codex、ZCode 和 DeepSeek Harness。需要登录的 Claude Code 可稍后再接入。 |
| [02A · 选择历史会话范围](screenshots/02A-import-history.png) | `/argus-modes.html#onboard` | 打开 Codex 的「选择范围」 | 只索引已添加项目的会话，预览时再读取内容。原始记录由各 Agent 保留。 |
| [03 · 选择可用模型](screenshots/03-model-default.png) | `/argus-modes.html#onboard` | 保存范围，设置 ZCode 的模型，勾选 GLM-4.5-Air，点 GLM-5 的默认标记 | 为 ZCode 勾选三个已有模型，将 GLM-5 设为默认。偏好只保存在 Argus。 |
| [04 · 设置中的 Agent 接入](screenshots/04-center.png) | `/argus-modes.html#center` | 完成接入后，从左下角进入「设置 → Agent 与模型 → Agent 接入」 | 在设置中心查看接入状态、重新检测本机工具，选择新会话默认使用的 Agent。 |
| [05 · 管理 ZCode 与默认 Agent](screenshots/05-agent-menu.png) | `/argus-modes.html#center` | 在「Agent 接入」中点击 ZCode，打开详情 | 检查可用模型和默认模型，可设为默认 Agent 或断开接入。 |

<a id="m02"></a>
## 02　项目会话 · 06–11

| 编号与截图 | 演练入口 | 操作或场景 | 核对结果 |
| --- | --- | --- | --- |
| [06 · 打开第一个项目](screenshots/06-home.png) | `/argus-home.html` | 在未添加项目的工作台查看「打开本地项目」入口 | 选择本地项目文件夹。左侧列出本机已接入的 Agent。 |
| [07 · 管理多个项目](screenshots/07-projects.png) | `/argus-thread.html#projects` | 点侧栏「项目管理」，切换到已有项目的样例 | 在同一个窗口核对各仓库的本地路径和会话数量。选择 Orbit Web，查看这个项目下的全部会话。 |
| [07A · 同一项目，多个 Agent](screenshots/07A-project.png) | `/argus-history.html#project` | 在项目视图查看 Orbit Web，暂不展开历史 | Orbit Web 的 5 个会话按最近对话时间排列。侧栏图标标明来源，导入的 12 个历史会话默认折叠。 |
| [07B · 预览历史会话](screenshots/07B-preview.png) | `/argus-history.html#preview` | 展开历史，打开 Codex 的「修复 Token 过期问题」 | 核对 Codex、原分支和最后一条消息。预览保留原位置，成功续聊后自动移到项目列表。 |
| [07C · 批量移到项目列表](screenshots/07C-select.png) | `/argus-history.html#history` | 退出预览，勾选两条「修复 Token 过期问题」 | 两条同名会话分别来自 Codex 和 Claude Code。核对摘要后一起移出，仍保留各自的上下文。 |
| [07D · 返回项目列表，可撤销](screenshots/07D-moved.png) | `/argus-history.html#moved` | 点「移到项目列表」，保留撤销提示 | 项目会话从 5 个增至 7 个，历史会话从 12 个减至 10 个。保留最后对话时间和原始记录。 |
| [07E · 按 Agent 筛选](screenshots/07E-filter.png) | `/argus-history.html#filter` | 在移出后的项目标题旁打开筛选菜单 | 7 个项目会话中，Codex 和 Claude Code 各有 3 个，Gemini CLI 有 1 个。筛选只影响当前项目的显示。 |
| [07F · 置顶或移回历史会话](screenshots/07F-menu.png) | `/argus-history.html#menu` | 筛选 Claude Code，右键刚移出的同名会话 | 筛选 Claude Code 后，右键置顶常用会话，或把暂时不用的会话移回历史。此操作不会归档或清理工作区。 |
| [07G · 按偏好展开历史会话](screenshots/07G-expanded.png) | `/argus-history.html#project` | 在设置的「项目与会话」中将导入的历史会话改为默认展开，点完成后重新进入 Orbit Web | 侧栏展开历史会话，项目列表仍保留原来的 5 条，12 条历史未被移入。 |
| [08 · 新建项目](screenshots/08-new-project.png) | `/argus-thread.html#create` | 打开「新建项目」，填 Slate Desktop 和路径，停在保存前 | 给 Slate Desktop 选择图标，填写项目名称和本地路径。 |
| [09 · 选择工作模式](screenshots/09-session.png) | `/argus-modes.html#select` | 点「新建会话」，检查模式选择区 | 选择项目，核对只读的分支和权限。单个 Agent、并行对比、团队协作共用一个入口。 |
| [09A · 未接入 Agent 时新建会话](screenshots/09A-no-agent.png) | `/argus-thread.html#options` | 依次断开全部 Agent 并保存，再从 Orbit Web 项目菜单选择「新建会话」，输入「帮我检查 GitHub 登录回调。」并按回车 | 统一进入工作模式选择页。保留项目，发送禁用，可重新接入 Agent。 |
| [10 · 整理会话](screenshots/10-sessions.png) | `/argus-thread.html` | 在登录会话标题旁点「当前会话菜单」 | 从会话菜单置顶、重命名、移动或归档当前会话。 |
| [11 · 跨项目搜索](screenshots/11-search.png) | `/argus-thread.html#search` | 在侧栏打开「搜索」，输入「登录」 | 搜索结果按项目标出来源，可打开 Orbit Web 或 Nova API 中的相关会话。 |

<a id="m03"></a>
## 03　模型调度 · 12–19

| 编号与截图 | 演练入口 | 操作或场景 | 核对结果 |
| --- | --- | --- | --- |
| [12 · 管理模型目录](screenshots/12-models.png) | `/argus-thread.html#models` | 从左下角进入「设置 → Agent 与模型 → 模型目录」 | 按名称或提供商搜索，选择可用模型。修改接入设置前可先核对所属 Agent。 |
| [13 · 添加模型](screenshots/13-models-add.png) | `/argus-thread.html#models` | 点「添加模型」，填入 GLM-5.1 和 Z.ai，暂不提交 | 核对模型名称与服务商。取消后回到原来的模型目录。 |
| [14 · 固定模型或自动轮询](screenshots/14-select.png) | `/argus-modes.html#select` | 在单个 Agent 模式打开模型选择器 | 优先分给占用会话最少的可用模型。占用相同时轮流分配，用户无需手填速率。 |
| [15 · 预览本次分配](screenshots/15-auto-preview.png) | `/argus-modes.html#select` | 选择「自动轮询」，发送任务，停在分配预览 | GPT-5.3-Codex 当前空闲。预览阶段还没有占用模型。 |
| [16 · 下一项任务如何分配](screenshots/16-auto-next.png) | `/argus-modes.html#select` | 确认分配，输入下一条注册验证码任务，重开选择器 | 上一项任务开始运行后，模型占用随之更新。下一次轮到 GPT-5.4 mini。 |
| [17 · 停止本次分析，释放占用](screenshots/17-release.png) | `/argus-modes.html#select` | 从左侧打开刚启动的任务，检查停止入口 | 停止本轮后释放模型占用，保留会话记录。 |
| [18 · 配置轮询池](screenshots/18-pool.png) | `/argus-modes.html#batch-pool` | 进入「设置 → Agent 与模型 → 轮询池」 | 按活跃会话数均衡分配，不预判服务商限流。模型会话数不设上限，任务并发仍由 Bot 控制。 |
| [19 · 查看调度记录](screenshots/19-log.png) | `/argus-modes.html#batch-log` | 打开调度记录，定位 ORB-245 | ORB-245 保留原分配模型和 HTTP 429 响应。仅记录本次请求结果，不重试、不换模型、不冷却。 |

<a id="m04"></a>
## 04　对话审查 · 20–28

| 编号与截图 | 演练入口 | 操作或场景 | 核对结果 |
| --- | --- | --- | --- |
| [20 · 就地回答当前问题](screenshots/20-chat.png) | `/argus-thread.html` | 打开登录会话，查看等待回答的问题 | 在输入框上方选择同邮箱账号的处理方式。滚动消息时问题保持可见，收起后保留选择和草稿。 |
| [21 · 原会话继续执行](screenshots/21-answered.png) | `/argus-thread.html` | 选择验证邮箱后关联已有账号，点「确认选择」 | 已选答案收入对话。右下角出现悬浮球，可切换 Agent 或提交代码。仍可重新选择账号关联方式。 |
| [21A · 在工作间隙提醒](screenshots/21A-checkpoint.png) | `/argus-thread.html` | 发送「请一并验证用户取消授权的情况。」，等回复结束 | 补充验证要求后，两条后台请求合并成一条摘要。可以现在处理，也可继续对话。 |
| [22 · 集中处理后台请求](screenshots/22-inbox.png) | `/argus-thread.html#inbox` | 从摘要点「现在处理」或直达「待处理」 | 从摘要进入待处理。回答登录凭证问题，或先选另一项。按 Esc 返回原会话，保留未发送的内容。 |
| [23 · 单独授权构建命令](screenshots/23-permission.png) | `/argus-thread.html#inbox` | 在待处理中选构建命令的授权项 | 先看 pnpm build 的用途、目录和影响，再选择稍后、拒绝或仅允许本次。 |
| [24 · 会话内终端](screenshots/24-terminal.png) | `/argus-thread.html` | 返回登录会话，打开终端并输入 `git branch` | 在聊天区下方检查当前目录和 Git 分支，右侧保留文件变更。 |
| [25 · 逐文件审查差异](screenshots/25-diff.png) | `/argus-thread.html` | 关闭终端，在变更区点「放大查看」 | 放大代码变更，查看增删并标记已读。标记只记录阅读进度，不会批准修改或提交。 |
| [26 · 配置快捷提交](screenshots/26-commit.png) | `/argus-thread.html` | 从 25 退出放大，标记首个文件已查看，点「稍后再看」，按住 Ctrl 单击悬浮球 | 从悬浮球核对提交方式、目标分支与同步开关。文件变更面板只用于审查差异，提交说明交给 Agent 生成。 |
| [27 · 设置中心与常规偏好](screenshots/27-settings.png) | `/argus-thread.html#options` | 点击左下角「设置」，进入「常规」 | 调整外观、打开方式和启动行为。网页与 Markdown 初始跟随 Windows，点击「完成」保存。 |
| [28 · 深色模式](screenshots/28-dark.png) | `/argus-thread.html#options` | 在「常规」里选深色并点击「完成」 | 回到登录会话，保留待回答的问题、未发送的草稿和代码差异。 |

<a id="m05"></a>
## 05　多 Agent · 29–34A

| 编号与截图 | 演练入口 | 操作或场景 | 核对结果 |
| --- | --- | --- | --- |
| [29 · 配置团队协作](screenshots/29-team-start.png) | `/argus-modes.html#team-new` | 在新建会话中选「团队协作」 | 由 Codex 主控，Claude Code 与 Gemini CLI 参与，三个 Agent 共同完成登录功能。 |
| [30 · 查看团队分工](screenshots/30-team.png) | `/argus-modes.html#team` | 打开已启动团队的进度视图 | Codex 负责认证，Claude Code 更新界面，Gemini CLI 验证登录流程。可向主控追加要求或发起快捷提交。 |
| [30A · 团队主控配置提交](screenshots/30A-team-publish.png) | `/argus-modes.html#team` | 在团队输入区保留草稿，点输入框下方的「提交代码」，选择 git mr，开启提交前同步目标分支 | 核对 Orbit Web、当前分支 main、目标 develop 和工作区 5 个文件改动。只给当前团队的 Codex 主控发送提示词。 |
| [30B · 团队主控接收提交请求](screenshots/30B-team-receipt.png) | `/argus-modes.html#team` | 在 30A 预览提示词，点「保存并发送」 | 主控会话显示提交提示词和模拟回复。原草稿保留，文件变更未清空。 |
| [31 · 发起并行对比](screenshots/31-compare-start.png) | `/argus-modes.html#compare-new` | 切到「并行对比」，查看 API 用量卡片的任务设置 | 三个 Agent 从同一分支创建各自的 Git worktree，独立完成同一个 API 用量卡片需求。 |
| [32 · 聚焦需要回答的一路](screenshots/32-compare-live.png) | `/argus-modes.html#compare-live` | 打开进行中的对比，查看 Claude Code 的问题 | 在输入框上方回答 Claude Code 的问题。展开三路执行记录后仍可直接确认，另外两路继续运行。 |
| [32A · 按需查看执行记录](screenshots/32A-compare-record.png) | `/argus-modes.html#compare-live` | 展开详细执行记录，不重复回答 | 打开详细执行记录核对各路进展。问题只需回答一次，其他会话无需等待。 |
| [33 · 先看共识，再看差异](screenshots/33-parallel.png) | `/argus-modes.html#parallel` | 切到已完成的对比，保持未选中 | 三套方案都满足 7 天用量与环比要求。按趋势、峰值或两周差异选择关注点，默认不选中任何方案。 |
| [33A · 按目标核对证据](screenshots/33A-compare-evidence.png) | `/argus-modes.html#parallel` | 选择「每日峰值」，查看验证证据 | 选择「每日峰值」，核对柱状图的验证记录和遗漏场景。三个测试集不同，不能按通过数量排名。 |
| [34 · 对照代码再采纳](screenshots/34-compare-code.png) | `/argus-modes.html#compare-code` | 打开代码对比，定位同一文件 | 在同一文件里比较两套实现。同步滚动定位差异，确认目标方案后再采纳。 |
| [34A · 明确采纳的对象](screenshots/34A-adopted.png) | `/argus-modes.html#compare-code` | 点击采用 Claude Code 方案的主按钮 | 采纳后保留代码对照，并在原按钮位置反馈已选的 Claude Code 方案。 |

<a id="m06"></a>
## 06　我的 Bot · 35–43

| 编号与截图 | 演练入口 | 操作或场景 | 核对结果 |
| --- | --- | --- | --- |
| [35 · 创建项目 Bot](screenshots/35-bot-create.png) | `/argus-bot.html` | 创建巡检助手，选择 Nova API 和 Claude Code | 一个 Bot 绑定一个项目，所有对话共用此项目。 |
| [36 · 宿主 Agent 的高级选项](screenshots/36-bot-lead.png) | `/argus-bot.html` | 展开「高级选项」，停在宿主 Agent | 提示词限定分发和收集职责。Argus 提供内置调度工具，外部业务 MCP 默认关闭。 |
| [37 · 子 Agent 的高级选项](screenshots/37-bot-worker-prompt.png) | `/argus-bot.html` | 切换到子 Agent 页签，核对工具与提示词 | 分别配置子 Agent 的工具权限和提示词，约定先分析，等你确认后再改。 |
| [38 · 切换 Bot 与设置任务并发](screenshots/38-bot-switch.png) | `/argus-bot.html` | 创建巡检助手后打开 Bot 名称菜单，将并发任务数增至 4 | 当前 Bot 空闲时可调整并发任务数，范围 1–8，默认 3。切换 Bot 后各自保留设置。 |
| [39 · 从项目内发起任务](screenshots/39-relay-home.png) | `/argus-bot.html` | 切换回小汐，打开新对话 | 输入问题或选择外部文件。小汐只处理 Orbit Web 的任务，可查询本项目的历史进度。 |
| [40 · 整理首页示例](screenshots/40-bot-cards.png) | `/argus-bot.html` | 点击「编辑示例」 | 在首页调整卡片顺序、显示状态，或新增常用问法。 |
| [41 · 编辑示例卡片](screenshots/41-bot-card-editor.png) | `/argus-bot.html` | 点击「按标题分析」卡片的编辑按钮 | 为“按标题分析”选择图标、标题和填入对话框的文字。 |
| [42 · 查看绑定项目](screenshots/42-bot-project.png) | `/argus-bot.html` | 点击输入框下方的 Orbit Web | 展示小汐的项目范围。处理其他项目时，请切换或创建对应的 Bot。 |
| [43 · 选择子 Agent](screenshots/43-bot-worker.png) | `/argus-bot.html` | 点击「按标题分析」并打开子 Agent 菜单 | 为当前对话的新任务选择执行者。 |

<a id="m07"></a>
## 07　会话与工作区 · 44–51A

| 编号与截图 | 演练入口 | 操作或场景 | 核对结果 |
| --- | --- | --- | --- |
| [44 · 独立会话内确认](screenshots/44-relay-session.png) | `/argus-bot.html#session` | 打开 S-1042 的订单问题 | 核对方案和写入范围，在输入框上方开始修复或拒绝。可直接输入调整要求。 |
| [44A · 只读分析直接答复](screenshots/44A-read-only.png) | `/argus-bot.html` | 新建独立会话，选择仅分析，输入「弱网下重复提交订单」并推进分析 | 只展示分析结论，不创建审批、写入授权或工作区。 |
| [44B · 拒绝本次修改](screenshots/44B-declined.png) | `/argus-bot.html#session` | 在 44 点「拒绝」 | 保留原结论和拒绝记录，关闭本版授权。可以补充要求再核对新版。 |
| [45 · 同项目双单](screenshots/45-parallel-draft.png) | `/argus-bot.html` | 点击首页「同项目并行」示例 | 订单筛选与小屏表头都属于 Orbit Web。按行输入两个问题，发送前可以编辑。 |
| [46 · 并行只读分析](screenshots/46-parallel-analysis.png) | `/argus-bot.html` | 发送两项问题 | 两项在本对话内分别分析，未授权前不创建写入目录。 |
| [47 · 两项方案分别确认](screenshots/47-parallel-approval.png) | `/argus-bot.html` | 模拟两项分析完成 | 同一项目的两份方案独立等待确认。修改时默认分别使用独立 worktree。 |
| [48 · 检查第一项写入范围](screenshots/48-parallel-scope.png) | `/argus-bot.html` | 展开订单筛选问题 | 核对订单筛选的方案和文件，另一项仍待确认。 |
| [49 · 先允许一项修改](screenshots/49-parallel-first.png) | `/argus-bot.html` | 仅批准订单筛选方案 | S-1050 在自己的 worktree 修改，表头问题仍等待确认。 |
| [50 · 同项目并行修改](screenshots/50-parallel-worktrees.png) | `/argus-bot.html` | 再批准表头方案并收起详情 | Orbit Web 的两项修改分别进入独立 worktree，分支与目录各自可见。 |
| [51 · 查看任务工作区](screenshots/51-task-worktree.png) | `/argus-bot.html` | 展开小屏表头任务，进入对应会话 | 核对 S-1053 的分支和目录，仅在该工作区修改和验证。 |
| [51A · 确认附件所属项目](screenshots/51A-report-project.png) | `/argus-bot.html` | 选择外部 Markdown 后发送 | 附件只能作为新任务输入，先确认是否属于该 Bot 绑定的项目。 |

<a id="m08"></a>
## 08　任务分发 · B01–B13、52–62A

| 编号与截图 | 演练入口 | 操作或场景 | 核对结果 |
| --- | --- | --- | --- |
| [B01 · 一句话交办六张问题单](screenshots/B01-six-intake.png) | `/argus-bot.html#six` | 在小汐首页选择「拆解 6 张问题单」，检查可编辑的目标和授权 | 确认 Orbit Web 的 6 张原单和本批权限。常规修复可自主进行，业务规则需要人决定。 |
| [B02 · 主 Agent 核对上下文](screenshots/B02-six-analysis.png) | `/argus-bot.html#six` | 发送目标，查看只读分析 | 从原单、复现路径和已有任务核对分组依据，尚未启动执行会话。 |
| [B03 · 六张单拆成四个任务](screenshots/B03-six-plan.png) | `/argus-bot.html#six` | 查看拆解方案 | 保留全部单号，说明分组依据和依赖关系，可独立修改的任务默认并行。 |
| [B04 · 用自然语言调整拆分](screenshots/B04-six-revision.png) | `/argus-bot.html#six` | 发送「#1053 和 #1054 分开处理，其他按你的建议来」 | 更新为 5 项，搜索两单仍联合修复。订单拆成两个任务，保留执行依赖。 |
| [B05 · 三项并行，两项待决策](screenshots/B05-six-dispatch.png) | `/argus-bot.html#six` | 确认拆分并开始执行 | 授权范围内的三项各有独立工作区，两个业务问题进入待处理。 |
| [B05A · 执行中追加两张单](screenshots/B05A-six-append.png) | `/argus-bot.html#six` | 点「追加两单」或发送「再帮我处理 #1056 和 #1057」 | 根据原单引用，#1056 补入上传任务。#1057 新建任务，已有的 3 项继续执行。 |
| [B05B · 有空位时自动启动下一项](screenshots/B05B-six-refill.png) | `/argus-bot.html#six` | 点击「推进演示」模拟一项验证完成 | 一项验证完成，#1057 自动开始，其他两项继续执行。3 个并发名额保持占满。 |
| [B05C · 折叠任务面板继续对话](screenshots/B05C-six-chat.png) | `/argus-bot.html#six` | 折叠面板，询问整体进度 | 回看追加记录，核对 8 张单、6 个任务和当前并发进度。 |
| [B05D · 单项提前终止](screenshots/B05D-six-stopped.png) | `/argus-bot.html#six-retry` | 直接进入「提前终止 · 手动重试」，或从 B05 打开 #1052，点「模拟提前终止」 | 任务 03 释放名额，保留工作区和改动。卡片提供「重试」，其余任务继续。 |
| [B05E · 在对话中重试任务](screenshots/B05E-six-retry-chat.png) | `/argus-bot.html#six-retry` | 从 B05D 确认 #1053 进入人工退款审核，折叠任务，发送「帮我重试一下 #1052」 | Bot 确认只重试任务 03。并发已满，保留原上下文和改动，等待空位。 |
| [B05F · 重试等待并发名额](screenshots/B05F-six-retry-queue.png) | `/argus-bot.html#six-retry` | 展开任务面板 | 3 个名额均在使用。任务 03 排队等待第 2 次执行，无重复任务或新工作区。 |
| [B05G · 在原工作区继续执行](screenshots/B05G-six-retry-run.png) | `/argus-bot.html#six-retry` | 点「推进演示」释放一个名额 | 任务 03 在原分支开始第 2 次执行，任务 02、04 继续，任务 01 已验证。 |
| [B06 · 核对任务与工作区](screenshots/B06-six-worktrees.png) | `/argus-bot.html#six` | 展开面板，查看各项工作区 | 已启动的 4 个任务各有独立分支和目录，等待业务决定的 2 项尚未创建工作区。 |
| [B07 · 在待处理决定退款规则](screenshots/B07-six-decision.png) | `/argus-bot.html#six` | 返回进度，推进演示，打开侧栏待处理，选择人工审核 | 同一份决定可从两处处理。针对 #1053 展示一项明确选择及影响。 |
| [B08 · 在 Bot 内处理第二个问题](screenshots/B08-six-followup.png) | `/argus-bot.html#six` | 确认退款规则，返回 Bot，查看 #1054 | 在 Bot 输入框上方确认重复提交的处理方式。返回进度可暂缓决定，其他任务继续执行。 |
| [B09 · 按依赖继续执行](screenshots/B09-six-dependency.png) | `/argus-bot.html#six` | 确认重复提交规则，推进至取消逻辑验证完成 | #1054 沿用 #1053 的验证结果，独立分支执行，已完成任务保留结果。 |
| [B10 · 按执行分支选择待提交变更](screenshots/B10-six-delivery.png) | `/argus-bot.html#six` | 推进至全部验证，勾选需要交付的分支 | 默认仅修改与测试。8 张单对应 6 条分支，可单独选择或批量交付。 |
| [B11 · 检视变更和验证结果](screenshots/B11-six-review.png) | `/argus-bot.html#six` | 查看上传任务的变更与测试 | 核对原单 #1051 与 #1056、代码差异和兼容性验证，尚未提交。 |
| [B12 · 确认 Git 交付范围](screenshots/B12-six-confirm.png) | `/argus-bot.html#six` | 返回清单，全选后点「提交并创建 MR」 | 确认目标分支、每个来源分支和将执行的步骤，取消不会变更交付状态。 |
| [B13 · 分支交付与 MR 回执](screenshots/B13-six-published.png) | `/argus-bot.html#six` | 确认提交、推送并创建 MR | 按分支查看模拟提交号和 MR，均待人工检视。仍可发消息查询原单。 |
| [52 · 按标题下发分析](screenshots/52-relay-titles.png) | `/argus-bot.html` | 在小汐首页点「按标题分析」，暂不发送 | 每行输入一个问题，要求先给方案。此时无需报告文件或线上问题单。 |
| [53 · 同项目并发分析](screenshots/53-relay-analysis.png) | `/argus-bot.html` | 发送两条示例标题，检查独立子会话 | 两项都在 Orbit Web 内只读分析，每项有自己的子会话。 |
| [53A · Bot 并发满额后排队](screenshots/53A-model-queue.png) | `/argus-bot.html` | 在小汐名称菜单将并发任务数设为 1，发送按标题分析示例并展开 S-1051 | S-1050 分析中，S-1051 等待小汐的任务名额。首项待确认后，第二项自动开始分析。 |
| [53B · 执行中锁定并发设置](screenshots/53B-bot-limit-locked.png) | `/argus-bot.html` | 在 53A 中打开小汐名称菜单 | 显示 1 项执行中，增减按钮均禁用。全部任务完成或仅剩待确认时恢复编辑。 |
| [54 · 只派发当前项目的问题](screenshots/54-bot-question.png) | `/argus-bot.html` | 另开对话，输入退出登录与小屏表头问题 | 小汐只派发 Orbit Web 的表头问题，Nova API 的问题保留在输入框并提示切换 Bot。 |
| [55 · 查看回传的修改方案](screenshots/55-relay-approval.png) | `/argus-bot.html` | 回到 53 的演示，模拟分析完成并展开 S-1050 | 回到订单列表问题，核对 S-1050 的原因、改法、验证方式和写入范围。 |
| [56 · 在待处理里核对写入](screenshots/56-plan-inbox.png) | `/argus-bot.html` | 从「待处理」选择订单列表的写入请求 | 同一个方案在 Bot 和待处理中共用一个决定。每项写入独立授权，也可以回原会话调整。 |
| [57 · 回到原会话补充要求](screenshots/57-adjust.png) | `/argus-bot.html` | 从待处理返回原会话，输入翻页多选的补测要求 | 请 S-1050 补测翻页后保留多选状态。补充要求会交给原来的子 Agent。 |
| [57A · 方案更新，旧版失效](screenshots/57A-adjusted.png) | `/argus-bot.html` | 发出补充要求，模拟更新方案 | S-1050 已返回 v2。旧版不能继续批准，核对新的验证条件和文件范围后再决定。 |
| [58 · 批准新版，续接原会话](screenshots/58-relay-resume.png) | `/argus-bot.html` | 核对并仅批准 v2，打开 S-1050 | 仅 S-1050 按确认后的 v2 方案继续修改和验证，S-1051 仍在等待。 |
| [59 · 执行中追加任务](screenshots/59-relay-append.png) | `/argus-bot.html` | 两项修改期间追加批量上传问题 | 本对话新增一项只读分析。正在修改的两项继续使用各自的工作区。 |
| [60 · 一次查看执行结果](screenshots/60-relay-results.png) | `/argus-bot.html` | 回到 58 的批次，单独批准第二项，模拟两项执行完毕 | 切回两条标题的批次。结果按任务汇总，保留变更文件、测试结果和子会话入口。 |
| [61 · 导出执行结果](screenshots/61-export.png) | `/argus-bot.html` | 打开「查看全部结果」，预览 `results.md` | 打开 results.md，按任务核对会话编号、变更文件与测试结果，可将报告下载到本地。 |
| [62 · 项目内只读 MR 检视](screenshots/62-flow-review.png) | `/argus-focus.html#mr` | 打开 GitLab MCP 的只读检视示例 | 小汐只检视 Orbit Web 的四个 MR，分别交给独立会话。不会自动发布评论。 |
| [62A · 按风险查看检视结果](screenshots/62A-mr-result.png) | `/argus-focus.html#mr` | 模拟检视完成，展开 !1186 | 四项结果合并回传。展开 !1186，定位到刷新令牌的代码行，检视意见保留在本地。 |

<a id="m09"></a>
## 09　专注调度 · F01–F13

| 编号与截图 | 演练入口 | 操作或场景 | 核对结果 |
| --- | --- | --- | --- |
| [F01 · 8 项任务，2 个决定](screenshots/F01-overview.png) | `/argus-focus.html#overview` | 打开小汐的并发概览 | 另一个批次里有 4 个会话等人。3 个共用一次项目确认，另 1 个需要写入授权。试用开关只调节新派发。 |
| [F02 · 按需展开 8 项任务](screenshots/F02-all.png) | `/argus-focus.html#overview` | 展开全部 8 项 | 对照会话、项目和阶段。只要还有独立工作就继续推进，等待中的会话不会阻塞整个 Bot。 |
| [F03 · 静默收集后台结果](screenshots/F03-events.png) | `/argus-focus.html#overview` | 打开「活动记录」 | 小汐把回传、测试与授权请求记录在这里。打开活动记录即可追溯，普通进度不逐条推送。 |
| [F04 · 回到单项代码审查](screenshots/F04-focus.png) | `/argus-focus.html` | 切至 Atlas Docs 的邀请链接审查 | 当前正在审查 Atlas Docs 的邀请链接。标记第 42 行并保留草稿，侧栏只显示 2 个决定。 |
| [F05 · 自己选择提醒时机](screenshots/F05-policy.png) | `/argus-focus.html` | 点「专注中」，查看两种提醒时机 | 等待明确的工作间隙，或持续显示摘要。单纯停止打字可能是在思考，不触发提示。 |
| [F06 · 标记已查看后再提醒](screenshots/F06-pause.png) | `/argus-focus.html` | 选择工作间隙，在当前文件点「标记已查看」 | 一段审查刚结束，摘要出现在输入框上方。选择现在处理或稍后再看，焦点仍由你控制。 |
| [F07 · 确认三项只读分析的范围](screenshots/F07-scope.png) | `/argus-focus.html` | 点「现在处理」，核对三项，确认 Orbit Web | 仅确认属于 Orbit Web 的条目，只对勾选项授权只读分析。 |
| [F08 · 单独核对订单方案](screenshots/F08-plan.png) | `/argus-focus.html` | 开始三项只读分析，再展开 S-1042 的目标文件 | 回到 S-1042 的 v2 方案。展开写入文件，核对来源会话、分支和基线，授权只对这一项生效。 |
| [F09 · 审批时收到新版](screenshots/F09-stale.png) | `/argus-focus.html` | 在演示场景中模拟审批前方案更新 | 子会话返回 v3，新增重试次数限制。旧版审批失效，核对新版前无法批准。 |
| [F10 · 核对最新范围后决定](screenshots/F10-new.png) | `/argus-focus.html` | 切到新版方案，重新展开文件范围 | 确认重试最多两次，重新展开两个目标文件。可以允许、拒绝、稍后处理或补充要求。 |
| [F11 · 区分已授权与已完成](screenshots/F11-done.png) | `/argus-focus.html` | 点「开始修复」，查看本轮决定 | 三项进入只读分析，一项按 v3 获得修改授权。这里只汇总本轮决定，执行结果稍后回传。 |
| [F12 · 恢复第 42 行和草稿](screenshots/F12-resume.png) | `/argus-focus.html` | 按 Esc 或点「返回原位置」 | 按 Esc 或点返回原位置。恢复阅读进度、滚动和文字选区，继续检查时间恰好相等时的行为。 |
| [F13 · 另一分支 · 整批都在等待](screenshots/F13-blocked.png) | `/argus-focus.html` | 另从 F04 模拟整批等待决定 | 其他 4 项都结束时，剩余 4 项全部受阻。此时只提前提醒一次，稍后再看不会自动授权。 |

<a id="m10"></a>
## 10　空间回收 · 63–69A

| 编号与截图 | 演练入口 | 操作或场景 | 核对结果 |
| --- | --- | --- | --- |
| [63 · 从历史任务进入](screenshots/63-space-entry.png) | `/argus-space.html#history` | 打开 Bot 的「历史任务」 | 在 Bot 的历史任务中查看占用空间、已归档会话和回收入口。 |
| [64 · 只归档，默认保留工作区](screenshots/64-space-list.png) | `/argus-space.html#open` | 点击「回收空间」，核对默认勾选项 | 8 个工作区中默认选中 5 项。仅归档会话，保留工作区和本地文件。 |
| [65 · 查看保护原因](screenshots/65-space-protected.png) | `/argus-space.html#open` | 点「查看 S-1052」核对保护原因 | S-1052 有两处未提交改动，不能清理。可单独归档会话并保留全部文件。 |
| [66 · 勾选清理并核对数量](screenshots/66-space-options.png) | `/argus-space.html#open` | 关闭详情，勾选「同时清理工作区」 | 归档 5 个会话并清理 5 个工作区，预计释放 6.4 GB。清理前还需核对范围。 |
| [66A · 按项目核对一次](screenshots/66A-space-confirm.png) | `/argus-space.html#open` | 点「核对清理范围」，暂不执行 | Orbit Web 与 Nova API 分组列出分支、会话和预计释放量。3 个受保护工作区自动排除。 |
| [67 · 查看回收结果](screenshots/67-space-done.png) | `/argus-space.html#open` | 确认回收五项，检查跳过项 | 示例释放 6.4 GB。未提交、未合并或仍在运行的 3 个工作区继续受保护。 |
| [67A · 只归档，保留工作区](screenshots/67A-archive-only.png) | `/argus-space.html#open` | 在 64 保持默认选项，点「仅归档」 | 归档 5 个会话，保留所有工作区和本地文件，不释放磁盘空间。 |
| [68 · 找回已归档会话](screenshots/68-space-archive.png) | `/argus-space.html#open` | 从完成提示查看「已归档」 | 查看原对话、改动记录和提交信息。清理工作目录后，会话历史仍然可查。 |
| [69 · 恢复原会话和工作区](screenshots/69-space-restore.png) | `/argus-space.html#open` | 选择 S-1042，执行恢复 | 从归档中恢复 S-1042，原会话重新回到项目列表。可检查原提交并继续对话。 |
| [69A · 回到归档前的工作](screenshots/69A-space-resumed.png) | `/argus-space.html#open` | 打开恢复后的原会话，检查上下文 | 原会话的提交、验证记录和上下文仍然可查，可直接续写新的要求。 |

<a id="m11"></a>
## 11　安全护栏 · S01–S05

安全护栏默认关闭。本章与 P08 保留原始入口和操作描述，供对照既有图稿。本次仅做静态整理，标准版回归不进入这些场景。

| 编号与截图 | 演练入口 | 操作或场景 | 核对结果 |
| --- | --- | --- | --- |
| [S01 · 敏感仓库仅用内部模型](screenshots/S01-guardrails.png) | `/argus-guardrails.html#sensitive` | 在 Nova API 中展开企业 Agent 的模型列表 | Nova API 未列入白名单。固定选择和自动轮询都限于内部模型。仅接入外部模型的 Agent 也会锁定。 |
| [S02 · 白名单仓库可选外部模型](screenshots/S02-guardrails.png) | `/argus-guardrails.html#allowed` | 切换到 Orbit Web，检查同一个企业 Agent | 内部和外部模型都可用。自动轮询优先分配占用会话数最少的可用模型，本次预计使用 GPT-5.4。 |
| [S03 · 查询仓库白名单](screenshots/S03-guardrails.png) | `/argus-guardrails.html#policy` | 打开「安全护栏」，比较本机项目与已在白名单的仓库 | 组织统一管理白名单。Nova API 未列入，Pixel Kit 的 Git 仓库身份无法核验，两者都仅允许内部模型。 |
| [S04 · 拦截含敏感附件的外部请求](screenshots/S04-guardrails.png) | `/argus-guardrails.html#blocked` | 在 Orbit Web 选用 GPT-5.4，再添加来自 Nova API 的分析文档 | 发送按钮停用，草稿和附件保留。切换到内部模型后仍需要用户确认发送。 |
| [S05 · Bot 跨仓分发与排队](screenshots/S05-guardrails.png) | `/argus-guardrails.html#bot` | 在小汐的任务列表中核对三个独立子会话 | 主控使用内部模型分发和汇总。第三项虽属于 Orbit Web，却含有 Nova API 的附件。内部模型满载时仅该项排队。 |

<a id="m12"></a>
## 12　设置中心 · P01–P08

| 编号与截图 | 演练入口 | 操作或场景 | 核对结果 |
| --- | --- | --- | --- |
| [P01 · 通知与专注](screenshots/P01-notifications.png) | `/argus-thread.html#options` | 打开「通知与专注」 | 预览提醒出现的时机。可合并同一批次的提醒，选择是否显示已完成的任务。 |
| [P02 · Codex 接入与历史索引](screenshots/P02-codex.png) | `/argus-thread.html#options` | 进入「Agent 与模型 → Agent 接入」，点击 Codex | 检查登录状态、默认模型和历史索引范围。关闭索引后范围选择不可用。 |
| [P03 · 项目与会话偏好](screenshots/P03-projects.png) | `/argus-thread.html#options` | 打开「项目与会话」 | 查看默认工作模式、导入历史的折叠方式和并发任务的独立工作树偏好。 |
| [P04 · 默认打开方式](screenshots/P04-open-with.png) | `/argus-thread.html#options` | 在「常规」分别选择 Google Chrome 和 Visual Studio Code | 网页链接与 Markdown 文档分开设置。选择只在 Argus 生效，不更改 Windows 默认关联。 |
| [P05 · 深色外观与打开方式](screenshots/P05-dark.png) | `/argus-thread.html#options` | 沿用 P04，在「外观」中选择深色 | 预览深色设置中心。点「取消」放弃本次更改，点「完成」保存。 |
| [P06 · 关于 Argus](screenshots/P06-about.png) | `/argus-thread.html#options` | 打开「关于 Argus」 | 查看 Windows 版本标识与本地演示范围。 |
| [P07 · 编辑个人资料](screenshots/P07-profile.png) | `/argus-thread.html#options` | 点击设置左下角的用户信息 | 修改显示名称，保存后工作台侧栏同步显示。 |
| [P08 · 企业安全护栏](screenshots/P08-policy.png) | `/argus-guardrails.html#sensitive` | 在企业演练中打开左下角「设置 → 安全护栏」 | 只读查看仓库和允许使用的模型范围。普通部署默认不显示此页。 |

<a id="m13"></a>
## 13　聊天窗口 · C01–C20

| 编号与截图 | 演练入口 | 操作或场景 | 核对结果 |
| --- | --- | --- | --- |
| [C01 · 对话主窗口与多行输入](screenshots/C01-reply.png) | `/argus-thread.html#reply` | 进入「优化首页加载性能」，用 Shift + Enter 输入两行草稿 | Enter 发送，Shift + Enter 换行。中文输入法选词时不发送。执行者 Claude Code 与模型 Claude Sonnet 4.6 一致。 |
| [C02 · 思考摘要](screenshots/C02-summary.png) | `/argus-thread.html#reply` | 清空草稿后展开「思考摘要」 | 展示 Agent 提供的简短工作摘要与耗时，正文与结果仍在同一条回复中。 |
| [C03 · 工具调用与输出](screenshots/C03-tools.png) | `/argus-thread.html#reply` | 展开「调用工具」，点击运行 pnpm test:perf 的记录 | 核对命令、耗时和测试输出，可复制调用参数。工具引用的会话代码可在右侧预览。 |
| [C04 · 语法高亮代码](screenshots/C04-code.png) | `/argus-thread.html#reply` | 收起工具记录并点击「代码」 | 保留缩进和行号，可切换换行、复制代码或在对话中放大。点文件名打开只读代码标签。 |
| [C05 · 图表与数据表](screenshots/C05-data.png) | `/argus-thread.html#reply` | 切回「图表」，点击「查看数据表」 | 用同一批数据查看 7 次测量结果，可切回折线图或下载 CSV。 |
| [C06 · 消息内图片](screenshots/C06-image.png) | `/argus-thread.html#reply` | 切换到「图片」 | 对话内保留原图比例、文件名和尺寸。 |
| [C07 · 放大消息内图片](screenshots/C07-zoom.png) | `/argus-thread.html#reply` | 点击消息中的图片 | 查看图片细节，可缩放、滚动或保存。关闭后回到原消息。 |
| [C08 · 流程图](screenshots/C08-flow.png) | `/argus-thread.html#reply` | 关闭图片后切换到「流程图」 | 展示不同屏幕尺寸下选择封面图和优先加载的步骤。 |
| [C09 · Mermaid 源码](screenshots/C09-mermaid.png) | `/argus-thread.html#reply` | 在流程图上点击「查看 Mermaid 源码」 | 源码可复制和下载，也可直接切回图形。 |
| [C10 · 正文、列表与引用](screenshots/C10-prose.png) | `/argus-thread.html#reply` | 发送「用文字解释一下，为什么这次优化有效？」 | 标题、加粗、行内代码、有序列表和引用分层显示。 |
| [C11 · 行内网址与文件链接](screenshots/C11-inline.png) | `/argus-thread.html#reply` | 继续发送「只发链接就好。」 | 网页和 Markdown 文档按设置外部打开。复测脚本在右侧以只读方式显示，不执行。 |
| [C12 · 网站缩略图与访问地址](screenshots/C12-website.png) | `/argus-thread.html#reply` | 发送「复测脚本和报告放在哪？把本机和局域网的访问地址也发我。」并保存 P04 的两项选择 | 聊天中保留网页缩略图。本机和局域网地址可分别复制，点击后交给指定浏览器。示例链接只提示目标应用。 |
| [C13 · 悬停查看文件打开方式](screenshots/C13-markdown.png) | `/argus-thread.html#reply` | 在 C12 保留草稿，鼠标悬停「首屏复测.md」 | 显示完整路径、复制按钮和 Visual Studio Code。点击实际链接时由外部应用打开，不新增 Argus 标签页。 |
| [C14 · 服务停止与临时文件清理](screenshots/C14-expired.png) | `/argus-thread.html#reply` | 发送「演示失效后的链接」 | 停止的服务置灰。已清理的临时文件仍可复制原路径。 |
| [C15 · 深色模式下的图表](screenshots/C15-chart-dark.png) | `/argus-thread.html#reply` | 在新演练中选择深色外观并保存，查看初始回复的「图表」 | 对照七次优化前后的测量值与目标线。 |
| [C16 · 深色模式下的代码](screenshots/C16-code-dark.png) | `/argus-thread.html#reply` | 在深色对话中切换到「代码」 | 核对关键字、字符串、属性与行号的可读性。 |
| [C17 · 在右侧预览会话代码](screenshots/C17-source-tsx.png) | `/argus-thread.html#reply` | 发送「这次涉及哪些代码文件？」，收起后台提醒，点回复中的 Hero.tsx | 右侧只读标签显示 TSX、行号与语法高亮。左侧保留原对话和输入框。 |
| [C18 · 切换到 PowerShell 脚本](screenshots/C18-source-script.png) | `/argus-thread.html#reply` | 在同一回复点 check-lcp.ps1 | 原标签更新为 PowerShell，行号从 1 开始。脚本仅显示文本，不执行。 |
| [C19 · 深色代码预览](screenshots/C19-source-dark.png) | `/argus-thread.html#reply` | 保持 C18 的脚本打开，在设置中选深色，点「完成」 | 脚本位置保留。核对深色背景上的数字、注释、字符串与关键字。 |
| [C20 · 从代码返回文件变更](screenshots/C20-source-review.png) | `/argus-thread.html` | 在 20 展开「已查阅 4 个文件」，点 src/lib/auth.ts | 右侧显示 TypeScript 源码，文件变更标签仍在。点「文件变更」或关闭代码即可回到差异。 |

<a id="m14"></a>
## 14　会话快捷操作 · H01–H02K

普通登录会话确认选择后出现悬浮球（21）。从右上角「更多操作」或离线演示目录可单独进入 H01 和 H02。首次体验 H02 时使用无已存配置的演示环境，已配置时可按 Ctrl 并用鼠标左键点球心重新配置。

| 编号与截图 | 演练入口 | 操作或场景 | 核对结果 |
| --- | --- | --- | --- |
| [H01 · Codex 额度用尽](screenshots/H01-quota.png) | `/argus-thread.html#handoff` | 查看「接入 GitHub 登录」会话 | 当前会话暂停发送。可查看改动、写草稿或从右侧悬浮球切换 Agent。 |
| [H01A · 悬停展开快捷操作](screenshots/H01A-wheel.png) | `/argus-thread.html#handoff` | 悬停球心，移到上半圆「切换 Agent」 | 两个扇区叠加在原窗口上。对话和输入框不改变宽度，悬停不执行操作。 |
| [H01B · 切换到新会话](screenshots/H01B-new.png) | `/argus-thread.html#handoff` | 点「切换 Agent」，保留「新会话」，选 DeepSeek Harness | 先核对项目、分支、工作进度与下一步，再选择是否填写交接备注。 |
| [H01C · 交给已有会话](screenshots/H01C-existing.png) | `/argus-thread.html#handoff` | 选择「已有会话」里的「登录回调测试」，填写「先补取消授权和回调超时的测试，保留现有登录逻辑。」 | 只列同项目、工作区、分支与权限相符的空闲会话。未发送的草稿留在原会话。 |
| [H01D · 接手并继续开发](screenshots/H01D-continued.png) | `/argus-thread.html#handoff` | 点「切换并继续」，等 DeepSeek Harness 回复 | 保留目标会话的原消息，交接卡记录来源、分支、进度和备注。可打开当前变更。 |
| [H01E · 回看原会话](screenshots/H01E-original.png) | `/argus-thread.html#handoff` | 从接手卡点「原会话」 | 原会话只读，仍可回看消息与草稿。点「前往接手会话」回到正在工作的 Agent。 |
| [H01F · 预览代码时切换 Agent](screenshots/H01F-source.png) | `/argus-thread.html#handoff` | 重新打开 H01，点 login-form.tsx，悬停球心并移到上半圆 | TSX 代码预览与扇形菜单同时可见。圆盘留在对话区，不占用新的分栏。 |
| [H01G · 确认业务选择后交接](screenshots/H01G-decision.png) | `/argus-thread.html` | 在 20 选「创建独立账号」并确认，从悬浮球切换 Agent，选择 DeepSeek Harness | 预览中保留已确认的同邮箱处理要求、当前进度与下一步，草稿和执行授权仍留在原会话。 |
| [H01H · 回看交接时的变更](screenshots/H01H-snapshot.png) | `/argus-thread.html` | 从 H01G 切换并继续，回到原会话，展开「已修改 3 个文件」，点 login-form.tsx 的查看变更按钮 | 右侧显示交接时的只读快照。原记录保留三个文件，可切换查看，不提供提交或撤销。 |
| [H01I · 深色模式下切换 Agent](screenshots/H01I-dark.png) | `/argus-thread.html#handoff` | 在设置中选深色并保存，从悬浮球点「切换 Agent」，选择 DeepSeek Harness | 核对接手对象、分支、已完成工作和备注框的对比度。 |
| [H02 · 可提交的项目会话](screenshots/H02-ready.png) | `/argus-thread.html#publish` | 打开「接入 GitHub 登录」的正常额度示例 | 悬浮球收起，输入框上方显示源分支与工作区改动文件数。 |
| [H02A · 首次使用快捷提交](screenshots/H02A-hint.png) | `/argus-thread.html#publish` | 悬停球心，移到下半圆「提交代码」 | 提示两种提交方式和 Ctrl + 鼠标左键重配。悬停不发送消息。 |
| [H02B · 选择 git push](screenshots/H02B-push.png) | `/argus-thread.html#publish` | 首次点「提交代码」 | 默认推送到同名远端分支。同步默认关闭，只显示工作区改动文件数。 |
| [H02C · 选择企业 PR 目标](screenshots/H02C-branches.png) | `/argus-thread.html#publish` | 切到 git mr，打开目标分支列表 | 可选择或输入目标分支。企业 PR 不允许与源分支同名。 |
| [H02D · 提交前同步目标分支](screenshots/H02D-rebase.png) | `/argus-thread.html#publish` | 选择 develop，打开「提交前同步目标分支」 | 当前分支将基于最新的 origin/develop 执行 rebase，Agent 负责预检与生成提交说明。 |
| [H02E · 预览提交提示词](screenshots/H02E-prompt.png) | `/argus-thread.html#publish` | 点「预览提示词」 | 核对预检、fetch、rebase 与 git mr 的顺序。提示词不携带工作区文件清单或指定文件数。 |
| [H02F · 复用已保存的提交配置](screenshots/H02F-saved.png) | `/argus-thread.html#publish` | 点「仅保存配置」，悬停「提交并创建 MR」扇区 | 提示 git mr、develop 和 rebase。普通单击直接向当前会话发送，Ctrl + 鼠标左键重新配置。 |
| [H02G · 当前会话接收提交请求](screenshots/H02G-request.png) | `/argus-thread.html#publish` | 单击「提交并创建 MR」 | 会话显示提示词与模拟回复。未纳入的改动保留在工作区，归属不清不单独弹窗。 |
| [H02H · 重新配置推送分支](screenshots/H02H-edit.png) | `/argus-thread.html#publish` | Ctrl + 鼠标左键点球心，选 git push，输入 review/github-login，关闭同步 | 可仅保存或保存并发送。取消会保留之前的配置。 |
| [H02I · 向指定分支发起推送](screenshots/H02I-sent.png) | `/argus-thread.html#publish` | 从 H02H 点「保存并发送」 | 当前会话收到指向 origin/review/github-login 的新提示词，已关闭的同步步骤不再下发。 |
| [H02J · 额度不足时仅保存配置](screenshots/H02J-blocked.png) | `/argus-thread.html#handoff` | 保留 H02H 的配置，打开 H01，按 Ctrl 并用鼠标左键点球心 | 原配置仍可修改。额度不足时禁用发送，切换 Agent 本身不会触发提交。 |
| [H02K · 深色模式下预览提交提示词](screenshots/H02K-dark.png) | `/argus-thread.html#publish` | 切到深色模式，打开首次提交配置，选 git mr、develop，开启同步并预览提示词 | 核对深色弹窗中目标分支、同步开关、提示词和发送按钮的层次。 |
