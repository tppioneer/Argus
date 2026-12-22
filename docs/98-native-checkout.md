# AG-10.1 · Windows 工作树与 ZCode 实际权限核对

Windows x64 0.6.0.71 · [OpenSpec](../openspec/changes/native-checkout/design.md) · [交互依据](64-viewshot-v2-review.md)

Windows 新工作树可能按 Git 配置检出 CRLF。ZCode 4.2.0 的会话协作模式和独立权限字段也分别变化。

## 界面

保留用户确认的文件内容与命令，并在 ZCode 诊断中按实际权限显示能否只读分析。

## 服务和数据

仅创建任务工作树时识别 Git 换行转换，写前再次精确核对。ZCode 仅在隔离工作目录发送无工具请求，核对 settings.permission.mode 和订阅快照，拒绝原生操作。

## 验收路径

复跑两个工作树的审批、测试及选定分支补推，使用从固定源码构建的 ZCode CLI 对接本机响应。严格保留内容和工作树的二次校验，真实程序与模拟模型的证据分别记录。

## Windows 检出

[0.6.0.70 的 Windows 联验](https://github.com/tppioneer/Argus/actions/runs/50858077385)中，OpenCode 两个通道和 DSH 的对话与 Bot 回执均通过。混合派发在新工作树替换前因检出字节不同停止。临时仓库现将 core.autocrlf 设为 true，复现 Windows 检出。宿主先在原目录核对审批版本，新建工作树时只接受相同内容或可逐字比对的 CRLF 与 LF 转换。随后两次核对检出字节，按用户批准的完整内容写入并复读。已有工作树仍使用精确比对。

## ZCode 独立进程

从 [82a618d](https://github.com/zai-org/ZCode/tree/82a618d43999f50b22115cfba5d602ec2c6b9e8b) 的锁文件用 pnpm 10.33.2、Node 24.22.3 构建 @zcode/cli 及其依赖，使用上游 runner.mjs 和 agent/zcode.cjs 组成独立入口。未打包 Web 或桌面程序，没有将第三方产物打入 Argus。Linux 本次生成的 zcode.cjs SHA-256 为 `0cd8cabfbe207963cccdb2913c9cb04dfc7becc979a7a5627c30f769d59c1812`。

- 上游 4.2.0 将协作模式与权限拆开。按 settings.permission.mode 核对专用会话的权限，明确禁用原生工具、MCP、工作流，继续拒绝工具申请。模型输入只含用户消息和选定上下文。
- 冷启动的事件序号从当前运行时快照起算。实测上一轮结束序号为 8，恢复快照序号为 3。订阅按新快照起点建立，在当次执行和线程内去重。旧消息按 SQLite 记录回看。
- 使用 `ARGUS_TEST_ZCODE` 指向 bin/zcode.mjs 后运行 TestZCodeCLI。临时模型文件只含本机测试服务和虚拟凭据。核对相同线程、无工具模型请求、用户停止后的原生确认和只读 Bot 子任务。权限拒绝与用户单选答复另由 TestZCodeSession 复核。尚未验证官方 Windows 可分发包及线上模型。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 65180be3ddaf37142c1c686eb8c5c4012531b840d9e5473b6d9d554d16954be7。

## Windows 交付

[构建 17f97c9](https://github.com/tppioneer/Argus/actions/runs/50859708627) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.71/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.71/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[交接摘要](evidence/ag-10.1/codex-transfer.png) · [授权范围](evidence/ag-10.1/codex-bot-scope.png) · [结果预览](evidence/ag-10.1/codex-bot-results.png) · [子会话派发卡片](evidence/ag-10.1/codex-dispatch.png)。模型响应由本地测试服务提供。

## Windows 联验

- [Windows 适配器作业](https://github.com/tppioneer/Argus/actions/runs/50859708420)核对 OpenCode 1.19.6 两种通道、DSH 0.3.0-rc.4、同仓库两项提案与提交补推流程、Antigravity 1.6.1 的独立握手。使用正式 CLI 和本地模型服务，表单使用测试进程。未登录个人 Google 账号。
- [Windows 主流程](https://github.com/tppioneer/Argus/actions/runs/50859708627)含 Codex 0.172.0 和 0.179.0 的本机模型回放、桌面宿主及安装升级。截图对应 Windows WebView2。
