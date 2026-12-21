# Agent 适配调研记录

本记录以 [V0.5](../../../docs/82-task-integration.md) 为 Argus 基线。表中版本来自一次 Windows 开发环境探测，不是最低版本要求。外部仓库、产品文档与本机版本可能不同。实现时按目标发行版重新取证。下列观察不代表 Argus 已完成适配。

## 接入范围

保留 Codex 主控、已有普通会话和交付服务。先升级 OpenCode，再接 DeepSeek Harness、Google Antigravity CLI，最后处理 ZCode 的专有协议。前三者共用 ACP 客户端，各自保留启动、登录、权限与恢复规则。ZCode 单独适配。新 Agent 先进入普通会话，通过权限核验后再进入「我的 Bot」。

| 执行者 | 推荐入口 | 调研环境证据 | 首批目标 |
| --- | --- | --- | --- |
| OpenCode | `opencode acp`，既有线程保留 `run --pure --format json` | 桌面 2.2.3，npm CLI 1.18.35。已实测后者的 ACP 空会话恢复 | 从仅接收文本扩展到可授权的项目查阅 |
| DeepSeek Harness | `dsh --profile acp` | 本地源码构建 0.1.2-alpha.3（dd6322d604），已实测 ACP 空会话恢复。通过构建入口探测 | 独立分析、工具进度、取消、续聊 |
| Google Antigravity | 官方独立 `agy acp` | 桌面 2.40.0，PATH 与常见安装目录未发现 agy.exe | 提供 CLI 接入引导，验证问答、工具审批和取消 |
| 智谱 ZCode | 独立 CLI 的 `zcode app-server --stdio`，先验证协议版本 | 桌面 4.1.2 含内部 zcode.cjs，未检出独立 CLI | 协议验证后开放结构化对话，按能力逐步接入 Bot |

### 探测范围

Windows x64，两个独立临时配置目录。分别启动 OpenCode 原生程序、DSH 本地构建入口（Node.js 24.14.1）。在无用户模型凭据、无附加 MCP 的环境中，发送 ACP v1 的 `initialize → session/new → session/close`，退出进程后再启动，执行 `initialize → session/list → session/resume → session/close`。两个执行者均能找回原 ID 并成功续接。未发送 `session/prompt`，没有验证真实模型输出、审批、文件变更、测试或 Git。此为独立协议探测，尚未集成进 Argus。

- OpenCode 声明支持 load、list、resume、fork、close。实际只测了上面的序列。探测结果与新版文档的部分能力不同，开发时以当前安装和握手为准。
- DSH 的 ACP 服务报告版本 0.0.1，和程序包版本是两个字段。首次以 11.5 秒等待握手超时，延长等待后完整通过。不要在页面启动时同步拉起全部运行时，也不要把超时显示为未安装。
- Antigravity、ZCode 仅核对安装目录、程序资源、上游文档和公开代码。未安装额外 CLI，未使用已有桌面账号。未实测不等于不支持。

## 竞品取舍

| 观察 | Argus 采用的部分 | 本轮暂缓 |
| --- | --- | --- |
| [T3 Code 的 Antigravity](https://github.com/pingdotgg/t3code/blob/main/docs/user/providers-antigravity.md) 支持本机 PATH、手动路径及托管运行时。[探测代码](https://github.com/pingdotgg/t3code/blob/main/apps/server/src/provider/AntigravityInstallation.ts) 分别检查版本与 ACP 命令 | 让用户知道究竟在运行哪个文件。指定路径优先，失效时明确提示，已有会话不静默切换 | 自动下载和管理运行时、代管账号 |
| [T3 Code 的通用 ACP](https://github.com/pingdotgg/t3code/blob/main/docs/user/providers-acp.md) 直接列出 dsh 的启动参数，同时为 [OpenCode](https://github.com/pingdotgg/t3code/blob/main/docs/user/providers-opencode.md) 提供专门的服务模式 | 内部共享协议；界面保持四个命名清楚的执行者。若 OpenCode 的 ACP 后续缺少必要功能，再评估官方服务接口 | 任意启动命令、远端服务、第三方插件市场 |
| [Orca 的结构化聊天](https://github.com/stablyai/orca/blob/main/docs/site/content/docs/agents/native-chat.mdx) 区分原生聊天与终端，DSH 可进入聊天及 Bots。[支持表](https://github.com/stablyai/orca/blob/main/docs/site/content/docs/agents/supported.mdx) 对 ZCode 走终端，要求带 TUI 的完整 CLI | 分开标记「能启动」「能对话」「可由 Bot 派发」。终端能运行不能证明可准确处理审批和回执 | 解析终端屏幕来辨识成功、默认跳过权限 |
| [Orca 的 Antigravity 设置](https://github.com/stablyai/orca/blob/main/docs/site/content/docs/agents/antigravity.mdx) 单列 CLI 安装、路径、登录与再检测 | 缺 CLI 时给安装指引，找到后允许用户单独验证连接。模型列表与真实回复分开记录 | 用桌面端进程、缓存令牌或 Gemini CLI 替代 agy |

## 执行者差异

### OpenCode　先保留现有能力

[Argus 当前实现](https://github.com/tppioneer/Argus/blob/9cf5c0ab95acc344581149048f30664171bace23/internal/live/opencode.go) 在独立目录运行，禁用项目配置并拒绝全部工具。所谓只读目前是阅读用户交给它的文本。查仓库文件要另行开放。旧线程保留既有程序、模型、会话 ID 和传输方式，新建会话才试用 ACP。

[官方 ACP 文档](https://opencode.ai/docs/acp/) 说明工作目录可带入配置、插件和 MCP，同一进程同目录的会话还会共享部分服务器。首版按任务隔离进程，明确禁用未授权的配置来源。按[权限规则](https://opencode.ai/docs/permissions/)验证读取范围和提问。不能确认项目只读时保留现有文本方式。桌面与 CLI 主版本不一致时，禁止自动迁移原生会话库。

### DeepSeek Harness　保持单一调度者

使用 [官方 ACP profile](https://github.com/deepseek-ai/deepseek-harness/blob/9e7a0955611d0ce6ad198b8b750cbb90ee1d120b/packages/acp/acp/README.zh.md)，一个任务只挂一个主工作目录。DSH 负责执行这一项，Argus 决定哪些任务并行、何时追加与交付。首批不再套一层 SuperAgent 拆单。服务能报告已提交消息与工具状态，不承诺逐 token 输出。支持 resume，未提供 load 回放。Argus 自己持久化消息与执行证据。

官方明确提示失败的 prompt 可能仍留在原生队列。断线或结果未知时先展示「待核实」，不自动重发。确认旧尝试结束后，允许用户仅重试该任务，复用原工作树并记录新尝试。若原队列无法核清，提示用户检查旧会话，禁止在同一队列盲目重投。需要额外的内部状态或后代事件时才评估 [DSH SDK](https://github.com/deepseek-ai/deepseek-harness/blob/9e7a0955611d0ce6ad198b8b750cbb90ee1d120b/packages/sdk/README.md)。

### Antigravity　仅支持官方 CLI 路径

按 [Google 的安装说明](https://antigravity.google/docs/getting-started/?tab=cli) 与 [ACP 接口](https://antigravity.google/docs/cli/acp/) 检测 `agy.exe`。依次核对用户指定路径、PATH、`%LOCALAPPDATA%\agy\bin\agy.exe`，再检查 `agy --version`、`agy acp --help` 和协议握手。登录交给官方 CLI。[官方条款](https://antigravity.google/terms/) 对通过受支持接口调用原版运行时与在外部复用凭据有明确区分。

[完整指南](https://antigravity.google/docs/ide/extensions/acp/) 支持差异、提问、权限、取消和同轮引导。CLI 能列出自己的会话，无法用该通道导入 App 或 IDE 的对话。运行中再次发送可能改变当前轮，Bot 的追加须先进入 Argus 任务分类。原生已允许的操作可能不会再请求审批，[Windows 终端沙箱](https://antigravity.google/docs/sandbox/?tab=cli) 还有系统版本和更新要求。必须分开验证系统支持、原生规则和可写范围。Windows 10 也应能看到明确的能力限制。

### ZCode　独立适配，先查接口版本

[官方设计](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/apps/zcode-cli/docs/design/v2/zcode-protocol-agent-server.md) 采用 ZCode Protocol 的 NDJSON 帧。[桌面启动配置](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/packages/shared/src/zcode-agent-runtime.ts) 与 [V4 命令定义](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/packages/shared/src/zcode-protocol-v4/command.ts) 说明了启动、停止和交互应答。先确认独立发行版能提供匹配的创建、订阅、恢复、停止、权限答复，再做事件映射。不要拿相似的方法名推断兼容 ACP 或 Codex。

[命令行文档](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/apps/zcode-cli/docs/usage/02-cli-reference.md) 的 stream-json 可供诊断。[权限说明](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/apps/zcode-cli/docs/usage/05-permissions.md) 明确非交互 prompt 默认 yolo，plan 也不保证系统级只读。禁止在缺审批客户端时自动回退到默认 prompt。无法证实隔离时仅展示接入诊断，不开放真实项目任务。
