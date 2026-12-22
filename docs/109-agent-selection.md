# AG-13 · Windows 多版本 CLI 检测与选择

[OpenSpec](../openspec/changes/select-agent-installations/design.md) · [体验版 0.6.0.89](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.89)

## 用户路径

- 首次接入只列出发现的入口。点击接入后检查所选通道的版本和协议。可跳过引导，在设置中处理登录或配置。
- 设置 → Agent 与模型 → 重新检测。多个安装共存时打开版本菜单，可核对来源、版本、状态和路径。选择某项可查看具体诊断，重新检测恢复自动选择。「指定 CLI 路径」写入原有 programs.json，作为持久首选。
- 新会话按兼容性筛选，优先采用手动指定的安装，再查终端默认入口和其他候选。不会为了更高版本号覆盖首选。若手动路径已失效，会保留配置文件记录。旧会话始终检查原程序，不在其他版本自动续聊。
- 选择程序不代表登录或模型额度可用。登录检查仍独立，检测不安装、不登录、不发送消息。

## 技术范围

Codex、OpenCode、DeepSeek Harness、Antigravity、ZCode 共用发现和排序。OpenCode 的 run 与 ACP 分别检测。Codex 接受官方 Windows x64 压缩包原名、标准独立目录和已知 npm 布局。支持 PATH 以及用户和系统环境变量中的新安装提示。脚本只用于定位目录，不直接运行 cmd 或 ps1。DSH 和 ZCode 继续验证各自的脚本包。PowerShell 自定义函数、WSL、未识别的包布局不在本次范围。

## 验证

- OpenSpec 严格校验、39 份冻结参考、前端 32 项主流程和 13 个事件的契约回放通过。Go 主流程、go vet、Windows amd64 交叉编译通过。
- 目录样本核对独立包原名、标准目录、npm 安装和重开后的首选路径。公共目录测试以两个声明能力不同的模拟程序验证选用顺序、任务派发与按路径核验。
- 另在 Linux 临时目录用两份官方 Codex CLI 同时检查协议。按 0.172.0、0.179.0 的顺序注入候选，两版均可用，自动首选 0.172.0，固定路径查询仅返回 0.179.0。此验证不包含 Windows 注册表、真实账号和在线模型。
- Windows 原生 WebView2、适配器和附件发布结果以 [main 工作流](https://github.com/tppioneer/Argus/actions/workflows/contracts.yml) 中对应提交为准。用户设备的实际 PATH、个人配置和登录环境仍需现场核对。
