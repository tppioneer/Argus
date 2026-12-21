# Argus · Windows 模拟版交付记录

当前覆盖 V1.0 规划中的交互预览。Windows 客户端可以安装和运行，数据保存在本机 SQLite。模拟执行者使用预设的登录和首屏性能示例。没有接入真实 Agent、MCP 或用户仓库。不要将演示中的命令、报告路径、文件改动或测试结果当作实际操作。

[当前安装版与校验值](21-windows-release.md) · [小窗提问与审批实拍](36-wheel-clearance.md) · [验收进度](15-acceptance.md)

## 试用路径

**本地工作区启动**　打开数据库遇到占用或权限问题时，先关闭其他实例并核对可用空间、当前用户目录权限，再点击「重试」。若数据库版本不兼容或迁移未完成，请保留完整 db 目录和快照，按[恢复说明](21-windows-release.md)操作。[设计与验收](58-startup-recovery.md)

**升级与恢复**　升级前退出所有窗口，备份完整 db 目录。安装说明和恢复步骤见[Windows 交付说明](21-windows-release.md)，验收范围见[旧版数据演练](56-upgrade-profile.md)。

**会话整理**　打开独立会话，点击标题。可置顶、重命名、移回历史或归档。已打开多个项目时可把会话移至另一项目的列表，保留原工作目录。搜索结果显示两处归属。[操作和实拍](55-session-menu.md)

**项目管理与搜索**　点项目栏加号旁的管理按钮，新建项目时可选择图标并填写模拟目录。点铅笔修改名称，点眼睛切换侧栏可见性。在左上角「搜索」输入「登录」，项目会话、历史会话和已归档记录分组展示。点结果回到原记录。[操作和实拍](54-project-catalog.md)

**设置中心**　点击左下角齿轮。在常规、通知与专注、Agent 与模型、项目与会话之间切换，编辑后统一点「完成」。点击用户名称编辑资料。接入 OpenCode 后同样需要点「完成」。[操作和实拍](53-settings-center.md)

**富文本回复**　向会话发送「首页打开有点慢，帮我优化首屏加载，对比一下改动前后的效果。」展开工作摘要和工具记录，在图表、代码、图片、流程图之间切换。再发「用文字解释一下，为什么这次优化有效？」查看分层说明。[详细步骤](52-rich-results.md)

**聊天链接**　在设置里分别选择浏览器和 Markdown 编辑器，向会话发送「复测脚本和报告放在哪？把本机和局域网的访问地址也发我。」。悬停看路径，点击脚本查看代码，网址和 Markdown 仅提示模拟打开。[详细步骤](51-chat-links.md)

**快捷提交**　会话完成后，悬停右侧悬浮球并选择「提交代码」。可选 git push 或 git mr、输入或选择目标分支、开启提交前同步。点「仅保存配置」后下次单击按配置发送，Ctrl + 鼠标左键可重新配置。只向当前模拟会话发送提示词。[详细步骤](50-quick-submit.md)

**查阅归档**　在左下角「归档与回收」选择项目，点「已归档会话」。按标题或分支搜索，点击同名会话的标题核对来源，直接查看对话和差异。确认需要继续时再恢复。[详细步骤](49-archive-reader.md)

**归档与回收**　新建独立会话时选自动轮询，勾选「使用独立工作区」。模拟分配后，分析期间点「模型占用 → 结束会话」，再在左下角「归档与回收」勾选会话。默认仅归档。勾选清理选项后，点「归档并清理」核对分支，再点「确认回收」。可从「已归档会话」恢复。[详细步骤](48-cleanup-review.md)

**模拟套餐用尽**　在独立 Codex 会话发送「接入 GitHub 登录，保留 Google 登录，补齐授权回调测试。」。确认业务选择后，生成报告、批准修复并允许一次模拟验证。此例暂停五分钟，可先写草稿，或通过悬浮球交给已接入的 OpenCode 继续。[详细步骤](47-plan-pause.md)

1. 连接模拟 Codex，打开 Orbit Web。新建会话，选择固定模型可直接发送。选择自动轮询时先[预览分配](43-session-allocation.md)，确认后占用模型或排队。输入「检查登录超时后无法重新登录的问题，并补充回归测试。」在它回复时输入另一条消息，选排队或立即引导。待处理问题可以先选答案再确认。
2. 在原会话生成分析报告。到「我的 Bot」选择「从会话添加」，勾选已有报告，点击眼睛图标可预览。添加到草稿后可按行输入其他标题。核对每条的项目后分发。部分问题标题暂不明确归属时，可[先分发已有项目的任务](41-bot-project.md)，随后在任务卡上补选。粘贴 Windows 复制的带引号路径时，[同名外来报告](40-external-reports.md)需单独选择项目。点[查看报告](38-bot-reports.md)可在同一批次的原文间翻页。查进度、追加任务，分别回原会话决定是否修改。验证命令单独询问。结果回传后，展开单项看文件和验证记录，或在卡片底部[查看全部结果](39-bot-results.md)。
3. 在「设置 → Agent 与模型」为模拟 Codex 或已接入的 OpenCode [分别设置轮询池](42-agent-pools.md)，再在 Bot 输入区选择子 Agent 和自动轮询。同时分配数为 2 时，同项目三个标题可看到两个独立工作区运行、一个排队。待确认的任务释放名额。限流恢复使用模拟提供方的时间样例。真实工作树隔离和配额扣减未接入。
4. 接入模拟 OpenCode，开启历史索引。历史默认收起，移入项目后可按来源筛选。从悬浮球交接到新会话或生成提交提示词。只有确认后的模拟提示词进入对话，程序不执行 Git。
5. 在「我的 Bot」新建 Bot，选择宿主，在高级选项保存示例配置。首页修改示例，切换 Bot 后可找回窗口内草稿。重启保留配置与批次，未发草稿只在当前窗口内保留。

## 版本记录

各行指向当时的产品提交及其便携包。体验请使用最新版，旧程序不识别已升级的数据库。所有版本保持标准默认配置。

| 阶段 | 可复现功能 | 提交 |
| --- | --- | --- |
| T10–T22 | [消息与待处理](11-mock-acceptance.md)、[报告与决定](12-decisions.md)、[代码与验证](13-results.md) | [66e5422](https://github.com/tppioneer/Argus/commit/66e5422) |
| V0.2 预演 | [批量分发与收集](16-bot.md)，含批次关联持久化修复 | [b112ed4](https://github.com/tppioneer/Argus/commit/b112ed4) |
| V0.3 预演 | [按活跃会话轮询模型](17-scheduling.md) | [a52e448](https://github.com/tppioneer/Argus/commit/a52e448) |
| V0.4 预演 | [历史与交接、归档和回收](18-history.md) | [b19583a](https://github.com/tppioneer/Argus/commit/b19583a) · [beca2f1](https://github.com/tppioneer/Argus/commit/beca2f1) |
| V0.5 预演 | [结构化消息、打开方式、快捷提交](19-messages.md) | [9753b22](https://github.com/tppioneer/Argus/commit/9753b22) |
| V1.0 预演 | [项目和 Bot](20-preview.md) · [Windows 安装、升级和恢复](21-windows-release.md) | [78dc23a](https://github.com/tppioneer/Argus/commit/78dc23a) · [63f8fef](https://github.com/tppioneer/Argus/commit/63f8fef) |

## 交付核验

从 63f8fef 干净导出后，13 个前端主流程、13 个连续事件的契约回放、Go 模块校验、SQLite 两个主流程和 go vet 通过。重新构建的程序与两份声明均和便携包内文件逐字节一致。Chromium 独立预览和 Windows WebView2 各生成 79 张截图。原生工作台验收共 19 次启动，SQLite 在同一临时目录中连续恢复。安装版另用临时目录核对升级和卸载。

## V0.0.1 与 Windows 实拍

左列引用冻结原型，右列来自 [M02 原生 WebView2 验收](https://github.com/tppioneer/Argus/actions/runs/50660104033)。点开可看原图。原型包含展示外框，客户端只截取应用区域。当前对照用于检查信息和位置，主题、窗口、示例文字及数据量有差异，未做逐像素通过判定。

### 接入 Agent · 模拟探测与连接

| [原型 02](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/02-connect.png?raw=true) | [Windows 实拍](evidence/m02-windows/connect.png) |
| --- | --- |
| ![原型中的接入 Agent](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/02-connect.png?raw=true) | ![实拍中的接入 Agent](evidence/m02-windows/connect.png) |

### 模型下拉框 · 浅色菜单与当前勾选

| [原型 14](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/14-select.png?raw=true) | [Windows 实拍](evidence/m02-windows/model-light.png) |
| --- | --- |
| ![原型中的模型下拉框](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/14-select.png?raw=true) | ![实拍中的模型下拉框](evidence/m02-windows/model-light.png) |

### 对话和追问 · 待确认时仍显示底部输入框

| [原型 20](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/20-chat.png?raw=true) | [Windows 实拍](evidence/m02-windows/thread.png) |
| --- | --- |
| ![原型中的对话和追问](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/20-chat.png?raw=true) | ![实拍中的对话和追问](evidence/m02-windows/thread.png) |

### 待处理 · 后台请求与原会话跳转

| [原型 22](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/22-inbox.png?raw=true) | [Windows 实拍](evidence/m02-windows/inbox.png) |
| --- | --- |
| ![原型中的待处理](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/22-inbox.png?raw=true) | ![实拍中的待处理](evidence/m02-windows/inbox.png) |

### 代码预览 · 只读 TSX、语法高亮和行号

| [原型 C17](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C17-source-tsx.png?raw=true) | [Windows 实拍](evidence/m02-windows/result-tsx.png) |
| --- | --- |
| ![原型中的代码预览](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C17-source-tsx.png?raw=true) | ![实拍中的代码预览](evidence/m02-windows/result-tsx.png) |

### 自动轮询 · 按当前负载预估模型

| [原型 15](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/15-auto-preview.png?raw=true) | [Windows 实拍](evidence/m02-windows/pool-preview.png) |
| --- | --- |
| ![原型中的自动轮询](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/15-auto-preview.png?raw=true) | ![实拍中的自动轮询](evidence/m02-windows/pool-preview.png) |

### 分发与排队 · 模拟工作区独立，两路运行一路排队

| [原型 53A](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/53A-model-queue.png?raw=true) | [Windows 实拍](evidence/m02-windows/pool-parallel.png) |
| --- | --- |
| ![原型中的分发与排队](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/53A-model-queue.png?raw=true) | ![实拍中的分发与排队](evidence/m02-windows/pool-parallel.png) |

### 项目历史 · 同项目两种执行者的合成历史

| [原型 07A](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/07A-project.png?raw=true) | [Windows 实拍](evidence/m02-windows/history.png) |
| --- | --- |
| ![原型中的项目历史](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/07A-project.png?raw=true) | ![实拍中的项目历史](evidence/m02-windows/history.png) |

### 归档恢复 · 只修改工作区记录

| [原型 69](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/69-space-restore.png?raw=true) | [Windows 实拍](evidence/m02-windows/archive-restore.png) |
| --- | --- |
| ![原型中的归档恢复](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/69-space-restore.png?raw=true) | ![实拍中的归档恢复](evidence/m02-windows/archive-restore.png) |

### 悬浮操作 · 悬停展开，不挤压聊天宽度

| [原型 H01I](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H01I-dark.png?raw=true) | [Windows 实拍](evidence/m02-windows/quick-wheel.png) |
| --- | --- |
| ![原型中的悬浮操作](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H01I-dark.png?raw=true) | ![实拍中的悬浮操作](evidence/m02-windows/quick-wheel.png) |

### 提交配置 · 只生成模拟提示词

| [原型 H02K](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H02K-dark.png?raw=true) | [Windows 实拍](evidence/m02-windows/quick-config.png) |
| --- | --- |
| ![原型中的提交配置](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H02K-dark.png?raw=true) | ![实拍中的提交配置](evidence/m02-windows/quick-config.png) |

### 搜索 · 按项目和执行者区分同名会话

| [原型 11](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/11-search.png?raw=true) | [Windows 实拍](evidence/m02-windows/search.png) |
| --- | --- |
| ![原型中的搜索](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/11-search.png?raw=true) | ![实拍中的搜索](evidence/m02-windows/search.png) |

### 创建 Bot · 选择宿主后展开高级选项

| [原型 36](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/36-bot-lead.png?raw=true) | [Windows 实拍](evidence/m02-windows/create-bot.png) |
| --- | --- |
| ![原型中的创建 Bot](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/36-bot-lead.png?raw=true) | ![实拍中的创建 Bot](evidence/m02-windows/create-bot.png) |

### 编辑示例 · 每个 Bot 单独保存示例

| [原型 41](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/41-bot-card-editor.png?raw=true) | [Windows 实拍](evidence/m02-windows/bot-example.png) |
| --- | --- |
| ![原型中的编辑示例](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/41-bot-card-editor.png?raw=true) | ![实拍中的编辑示例](evidence/m02-windows/bot-example.png) |

### 首页示例 · 点击只填入输入框

| [原型 40](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/40-bot-cards.png?raw=true) | [Windows 实拍](evidence/m02-windows/custom-home.png) |
| --- | --- |
| ![原型中的首页示例](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/40-bot-cards.png?raw=true) | ![实拍中的首页示例](evidence/m02-windows/custom-home.png) |

### 重开后切换 Bot · 读取同一临时用户的 SQLite 记录

| [原型 38](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/38-bot-switch.png?raw=true) | [Windows 实拍](evidence/m02-windows/bots-restored.png) |
| --- | --- |
| ![原型中的重开后切换 Bot](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/38-bot-switch.png?raw=true) | ![实拍中的重开后切换 Bot](evidence/m02-windows/bots-restored.png) |

## 正式发布尚缺的证据

- [首版 31 条验收](15-acceptance.md)中，T22 当时有 9 条走通，14 条有部分证据，8 条仅静态核对。Q01–Q05 补验后，Mock 范围内的完整记录共有 29 条。详见[交付复估](28-mock-review.md)。后续产品负责人确认 R12-A 和 R12-B 手动验证通过，详见[当前验收结论](15-acceptance.md#当前验收结论)。
- [独立进程方案](../openspec/changes/add-windows-codex-runtime/proposal.md)保留为设计参考。实际 Windows 握手、线程绑定、工具请求、恢复和写入授权都未验证。不能用 Mock 检查点当成真实执行回执。
- [版本规划](02-roadmap.md)中的正式里程碑继续按依赖顺序推进。真实业务依赖包括项目权限、增量存储、隔离工作区、限流处理、外部程序、第二种实际 Agent。安装器仍为未签名预览。
