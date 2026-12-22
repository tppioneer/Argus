# AG-24 · Antigravity 自动接入

Windows x64 0.6.0.108 · [OpenSpec](../openspec/changes/auto-agent-setup/design.md)

## 交互与执行顺序

1. 设置 → Agent 与模型 → Antigravity。真实检测在已发现的路径上核验版本和 ACP 参数。只枚举路径及 Mock 不触发初始化。
2. 首次检测自动在用户目录下准备 `.gemini/argus-acp/settings.json`，已存在则只读校验。专用权限继续禁写、禁命令、禁 MCP、限制读取。配置冲突或存在额外扩展时保留原状，给出位置与重试操作。不要求删除目录，不改原生会话库。
3. 启动沙箱内独立进程，核对 ACP v1 身份，创建无 MCP 的空会话验证登录与模型。复用 Google 统一登录或已有专用登录，不执行交互式授权。明确缺少登录时提供可复制命令，优先使用支持的统一登录。协议、网络、配置和模型故障各自提示，不引导反复登录。
4. 优先读取 ACP model 选项和默认值，兼容旧 models 声明。清单不足时限时读取 agy models，按模型 ID 去重。仅拿到 CLI 列表不能判定可发送。切回窗口时自动刷新待授权结果，手动重新检测跳过缓存。
5. 当前已登录时只显示账号可用、模型数和默认模型，详细目录复用产品详情。发消息前复查权限。原生历史沿用 [AG-23](112-native-history.md) 独立配置和原生 ID。

## 契约与示例

ScanAgent、InspectAgent 仍返回 Installation，移除 PrepareAntigravity。公共可选 SetupStage 表示当前诊断阶段（cli、profile、protocol、session、models、ready），LoginAction 仅在确认缺少登录时取 unified 或 profile。命令由界面白名单映射，仅复制。Reason 为可展示摘要，保留 Account、Models、DefaultModel、ModelSource 与 Features 的职责。其他适配器缺省沿用既有流程。

```json
{"Agent":"agy","SetupStage":"ready","Account":"已登录","DefaultModel":"gemini-4-neon-high","Models":["gemini-4-neon-high","gemini-4-neon-low"],"ModelSource":"ACP 模型选项","Reason":""}
```

## 验收

正常流程验证自动创建和复用、空会话及模型目录、安装引导和状态刷新。官方 CLI 握手、协议样例、Windows CI 和用户真实 Google 账号分开记录。

### 本地验证记录

- 前端 `npm ci`、`npm run verify` 通过。32 项主流程，13 个连续事件契约回放一致。
- Chromium 中加载实际 InstallationPanel 与 useInstallation，使用模拟的宿主和剪贴板。复制 agy login、窗口重新聚焦后强制检测、显示已登录和两个模型、手动重新检测均通过。
- Go 主流程及 vet 通过。TestAgySetup 使用临时用户目录和已授权的 ACP 协议样例，首个进程启动即读取专用文件，CLI 补全两个模型，再次检测复用原文件。TestAgyFlow 验证对话、提问和许可。
- 官方 Linux agy 1.6.2 在临时目录完成 ACP v1 握手。用户先前提供的 Windows 1.6.2 结果属于旧版排查依据。云端无真实 Google 登录，不能据此确认新版在该账号下的模型数量或实际回复。
- Windows 自动构建与独立官方 CLI 检查见[主分支工作流](https://github.com/tppioneer/Argus/actions/workflows/contracts.yml)，产物见[体验版](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.108)。有登录或配置变化导致发送失败时，保留会话，失效的检测结果在下一次检查时刷新，不自动重发。
- 首轮 Windows 流程在检查六张安装卡片时仍等待固定登录命令。验收脚本已同步为六张卡片均核对安装提示词，Antigravity 核对无手动准备按钮，仅在待登录时核验命令白名单与剪贴板。
