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
