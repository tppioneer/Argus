# Windows 版本与只读证据清单

范围为提案任务 2.2 的静态复核。参考包沿用 [rust-v0.179.0](https://github.com/openai/codex/tree/def35dcf1e9d26e96d542cbe87d9db15d088cb6b)。所有链接均固定到该提交。后续 Windows CI 的原生程序版本为 0.179.0。这是 R01 当时使用的精确版本。R02 起按[实际协议和握手](../../../docs/60-agent-capabilities.md)开放能力。

## 安装来源

| 参考源 | 可以从源码确认 | 待 Windows 确认 |
| --- | --- | --- |
| [独立安装器](https://github.com/openai/codex/blob/def35dcf1e9d26e96d542cbe87d9db15d088cb6b/scripts/install/install.ps1#L932-L997) | 默认公开位置为 `%LOCALAPPDATA%\Programs\OpenAI\Codex\bin\codex.exe`。安装时 CODEX_INSTALL_DIR 可覆盖。x64 目标为 x86_64-pc-windows-msvc | 目标设备的实际来源、安装方式、可见入口与最终文件、位数、版本和发布来源。更新后再次核对 |
| [npm 入口](https://github.com/openai/codex/blob/def35dcf1e9d26e96d542cbe87d9db15d088cb6b/codex-cli/bin/codex.js#L20-L96) | Windows x64 对应 @openai/codex-win32-x64。入口按平台包解析 vendor，也可能使用自带 vendor。其下查找 `x86_64-pc-windows-msvc\bin\codex.exe` | 解析与已选安装一致的原生程序与随附组件。命令名、npm 包、原生文件各自有别。发现多个安装时留给用户明确选择 |

上述仅列两种已核对的分发来源。记录来源时不保存 PATH 全文、用户目录、令牌或个人账号。现有 Mock 卡片不代表已发现本地安装。

## 从样例到实际证据

| 环节 | 官方类型能说明什么 | 后续采集的最小证据 |
| --- | --- | --- |
| 环境 | [InitializeResponse](https://github.com/openai/codex/blob/def35dcf1e9d26e96d542cbe87d9db15d088cb6b/codex-rs/app-server-protocol/schema/typescript/InitializeResponse.ts) 包含平台、userAgent 和主目录。这里没有完整功能清单 | 匹配已选程序的版本、平台、握手结果和每项已验证能力。仅握手成功不显示全部可用 |
| Windows 运行环境 | [官方说明](https://github.com/openai/codex/blob/def35dcf1e9d26e96d542cbe87d9db15d088cb6b/codex-rs/app-server/README.md#L950-L957) 表示 MXC 已选中也会反馈 ready | 分开记录环境就绪、项目身份、线程实际权限和只读证据。ready 不能替代项目权限复核 |
| 初次分析 | [请求](https://github.com/openai/codex/blob/def35dcf1e9d26e96d542cbe87d9db15d088cb6b/codex-rs/app-server-protocol/schema/typescript/v2/ThreadStartParams.ts) 的 [SandboxMode](https://github.com/openai/codex/blob/def35dcf1e9d26e96d542cbe87d9db15d088cb6b/codex-rs/app-server-protocol/schema/typescript/v2/SandboxMode.ts) 使用 read-only。[结果](https://github.com/openai/codex/blob/def35dcf1e9d26e96d542cbe87d9db15d088cb6b/codex-rs/app-server-protocol/schema/typescript/v2/ThreadStartResponse.ts) 的 [SandboxPolicy](https://github.com/openai/codex/blob/def35dcf1e9d26e96d542cbe87d9db15d088cb6b/codex-rs/app-server-protocol/schema/typescript/v2/SandboxPolicy.ts) 使用 readOnly 和 networkAccess | 在授权的隔离样例中，核对实际 cwd、线程、审批、只读策略、工具可达范围，以及操作前后目录和写入记录。一次目录不变不能单独证明写入受限 |
| 历史续聊 | [恢复结果](https://github.com/openai/codex/blob/def35dcf1e9d26e96d542cbe87d9db15d088cb6b/codex-rs/app-server-protocol/schema/typescript/v2/ThreadResumeResponse.ts) 包含当前模型、目录、审批、沙箱和分页信息。[新轮请求](https://github.com/openai/codex/blob/def35dcf1e9d26e96d542cbe87d9db15d088cb6b/codex-rs/app-server-protocol/schema/typescript/v2/TurnStartParams.ts) 仍有独立覆盖项 | 重新核对来源与权限，按游标补齐历史后才能续聊。预览和编辑草稿不启动进程。Q06 的单次本地检查点仅证明模拟操作一致 |
| 引导和问题 | [引导](https://github.com/openai/codex/blob/def35dcf1e9d26e96d542cbe87d9db15d088cb6b/codex-rs/app-server-protocol/schema/typescript/v2/TurnSteerParams.ts) 必须有 expectedTurnId。[反向问题](https://github.com/openai/codex/blob/def35dcf1e9d26e96d542cbe87d9db15d088cb6b/codex-rs/app-server-protocol/schema/typescript/v2/ToolRequestUserInputParams.ts) 使用 isBlocking | 用正常会话分别记录引导接收与进入上下文、提问时的模式、回答和解除通知。Mock 的单题单选只代表其中一种交互 |

## 记录状态

[R01 Windows 记录](../../../docs/59-codex-live.md#windows-验收与实拍)包含官方平台包校验、隔离样例目录、双进程流式主流程、引导和恢复。模型端使用回环服务。目标设备与在线模型问答仍待确认。仅保留设备环境摘要、去标识化的会话映射、决定时间和验证结论。真实只读与写入审批必须分开验收。本阶段不开放写入或命令执行。
