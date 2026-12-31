# AGX-11 验证记录

本工单以 .217 的 4a0deca 为起点。Windows 交付版本 .218，工具独立版本 1.0.0，报告 schema 1。

| 层次 | 操作 | 核对范围 |
| --- | --- | --- |
| Go 主流程 | `go test -mod=readonly -count=1 -run '^TestDiagnosticJourney$' ./internal/acpdiag` | 独立子进程模拟 ACP，静态仅 initialize，主动使用两个进程、两条指令、分段接收、恢复、短码、列表、模型切换与复原。核对预览与实际文件一致，本地标识和命令参数不出现在 JSON 中 |
| 真实 CLI 与本地回环 | Linux OpenCode 1.19.6，acp --pure，临时 HOME、XDG 和本地 OpenAI 兼容服务，配置两个测试模型。临时 Go overlay 调用 Run | 收到两次单段回复，重启后 resume、短码回忆、用量事件、模型切换与复原回读及会话列表命中。无企业凭据，无真实模型推理 |
| 界面 | Chromium 加载独立页面，模拟宿主接口，使用回环报告 | 浅色、深色，静态与主动确认、可选模型、报告预览与导出入口。Windows 保存对话框另验 |
| 交叉编译 | GOOS=windows GOARCH=amd64 CGO_ENABLED=0，production 和 production,argus_capture | 独立 GUI、临时联验窗口和测试程序均为 Windows x64，Go vet 通过。正常包无调试端口 |
| 社区回归 | npm ci、npm run verify、go test -mod=readonly -count=1 ./... | 37 项前端测试、13 事件回放与 Go 主流程。未切换或测试安全护栏 |
| 首版 Windows 自动发布 | [主流程](https://github.com/tppioneer/Argus/actions/runs/52907442975) 中 Stage a completed Windows ticket | 运行临时 WebView2 窗口与模拟程序检查双模式、确认和脱敏预览。正式构建只打包诊断器、说明和许可证，GitHub 校验上传摘要。以 .218 对应运行结果为准 |

现场待验包括企业登录复用、内网代理、真实模型响应、原生会话持久性、目标模型回执和保存对话框。工具不主动实测业务 MCP、Bot 主控、权限审批或工程写入。见[内网使用说明](../../../docs/154-acp-diagnostics.md)。

## 独立维护

后续验证使用 acp-diagnostics 分支自己的 Windows 工作流。工具独立生成依赖声明、ZIP 和 SHA-256 校验文件。上表保留首版集成发布时的记录。
