# AG-10 · 同项目混合派发与结果核对

Windows x64 0.6.0.70 · [OpenSpec](../openspec/changes/mixed-execution/design.md) · [交互依据](64-viewshot-v2-review.md)

接入多个执行者后，用户需要核对每项的模型来源、操作范围以及与实际结果一致的交付清单。

## 界面

在方案确认时逐项选择执行者，按单项能力显示仅分析或授权上限。补充与新增权限分开。并发时整份结果随回执更新，任务详情与会话使用同一 Markdown 渲染。

## 服务和数据

审批绑定任务 ID、执行者与本机程序。派发时重新探测并核对能力，继续使用原并发名额。仅提交后保留该次选择，重开不提升交付级别。报告保存核对版本和内容摘要。

## 验收路径

在同一项目将六单四组修订为五项，三个名额并发，关联一单并新增一单，核对交接、决定、验证与逐分支交付。八单六任务可追溯到执行者与证据，独立追加不继承自动交付。各原生程序与企业服务的验收结果单列。

## 同一项目的证据

- TestCodexConversation 使用正式程序，模型由本机 HTTP 服务响应。六条输入先分四组，修订成五项，业务决定在原请求答复。Codex、Codex、DSH 三个名额占满时，补入 #1056 并新增 #1057。手动停止 #1052 后只重排该任务，核对其余五份回执未变。单独批准 #1057 修改与测试，验证后没有交付。原范围的 #1051 在独立工作树验证后提交、推送，记录测试 MR。重开 SQLite 后按原验收范围导出，逐字对照预览。单独运行 Codex 的 Windows 作业使用三个 Codex 会话。
- TestParallelProposals 在同一批把默认 OpenCode ACP 的第二项交给 DSH。两个程序各自生成 sum.js 的不同提案，宿主在两棵工作树执行 Node 测试。仅提交第一条分支，再用同一提交补推与创建 MR。核对本地 bare origin 的实际引用以及第二条分支的基线。
- TestOpenCodeSession 核对人工交接、原线程重开与子任务。TestTaskWorkspace 核对手动重排时工作树和既有改动仍在。测试 MR 使用临时仓库内的 Git 别名返回固定地址，未访问企业服务。

## 客户端核对

本地 Chromium 使用实际 React 组件与模拟 Wails 回执。核对单项选择、回到交付窗口仍只选原分支且保持仅提交、预览保持打开时切换修订并保存当期内容。任务详情和来源会话复用 LiveReply，核对标题、列表、表格、代码和段落。宽表在卡片内横向滚动。保存只认用户看到的内容，正文从同一执行的完整回复读取，依赖上下文仍取短摘要。覆盖 [#9](https://github.com/tppioneer/Argus/issues/9) 和 [#10](https://github.com/tppioneer/Argus/issues/10) 的正常操作路径。

## 执行者与范围

| 程序与通道 | 模型来源及有效权限 | 已核对 |
| --- | --- | --- |
| Codex App Server 0.179.0 | 本机默认或模型池。结构化规划、建议、逐项审批 | Linux 正式程序及本机响应，Windows 0.172.0 和 0.179.0 均使用本机响应服务 |
| [OpenCode 1.19.6](92-opencode-acp.md) | 设置中指定 provider/model。run 只读文本，ACP 可附指定源码并给出建议 | Linux 与 Windows 正式程序，本机响应 |
| [DSH 0.3.0-rc.4](93-dsh-session.md) | ACP profile 使用 deepseek-v4-flash。禁用原生工具，宿主读取指定源码、审批建议 | Linux 与 Windows 正式程序及本机响应，核对工具列表和恢复 |
| [Antigravity 1.6.1](94-antigravity-acp.md) | 专用账号的可见模型。只读，许可限指定附件 | Windows 与 Linux 官方程序握手，独立协议样例验证表单和许可。未使用 Google 账号 |
| [ZCode 4.2.0 源码](95-zcode-stdio.md) | 独立 CLI 返回的模型，ZCode Protocol 1，仅分析 | [AG-10.1](98-native-checkout.md) 使用源码构建的 Linux CLI 和本机模型，官方 Windows 发行包待验 |

## 交给 GA-01 至 GA-03

保留 [OpenSpec 未验收项](../openspec/changes/expand-agent-adapters/tasks.md)。需在有授权的 Windows 环境核对 Antigravity 账号、会话续接、交互许可和实际沙箱，以及 ZCode 官方 Windows 发行包。另行核对付费模型、企业 MR 和业务 MCP。Mock 工作区继续使用独立数据，不计入这些结果。Windows 文件版本与产品里程碑分开编号。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 2901bd0865d85325254d8539aa1f1fc24ef92a0940729b78583dc96c7b62bd84。

## Windows 交付

[构建 e76e6ae](https://github.com/tppioneer/Argus/actions/runs/50858077257) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.70/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.70/Argus-Setup-Windows-x64.zip.sha256)

此构建的 Windows 并发工作树验收在写入前停止。请使用 [0.6.0.71](98-native-checkout.md)。
