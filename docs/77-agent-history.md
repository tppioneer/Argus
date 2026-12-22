# AG-01 · 第二执行者与本地历史

Windows x64 0.6.0.50 · [OpenSpec](../openspec/changes/agent-history/design.md) · [交互依据](64-viewshot-v2-review.md)

UI-16 和 P02 要求设置中核对安装、登录、模型、历史来源。沿用已设计的第二执行者 OpenCode。保持真实与 Mock 数据隔离。

## 界面

新会话可切换 Codex 和 OpenCode。设置查看原生诊断，配置 OpenCode 默认 provider/model 和本地 Codex 历史扫描范围。历史默认折叠，可移到项目列表。

## 服务和数据

复用 Agent 发现与能力接口，检测 OpenCode run 的 JSON、pure 和会话参数。宿主以标准输入发消息，禁用工具和项目配置。记录原生会话 ID 与回执。SQLite v9 保存偏好，历史仅手动按已登记的本机项目读取，去重导入副本，不双向同步。

## 验收路径

用临时本地兼容服务与真实 OpenCode CLI 发送并恢复会话，再按项目导入 Codex 历史。同项目按最近会话混排。无原生能力时禁用相关操作。导入不改原有会话文件、不复制登录凭据、不自动连接模型。

## 使用与验证

Windows 请将原生 opencode.exe 放入 PATH，已在 OpenCode 完成相应提供方登录后填写 provider/model。Argus 使用独立配置目录 ~/.argus/opencode/opencode，不加载项目级配置。Codex 仍由原生 App Server 提供流式、编辑及审批。OpenCode 通过 stdin、JSON 文本事件与 --session 延续线程，模型收到已发送的文本。历史导入从 CODEX_HOME 或 ~/.codex 的 sessions 读取，每次最多导入 200 条新会话。

在隔离临时目录中用官方 OpenCode 1.19.6、兼容本机 HTTP 服务完成发送、断开、恢复和第二轮回复，原生会话 ID 一致。导入和移出历史折叠区使用临时 JSONL 验证。Windows 宿主主流程使用 Codex，未以真实付费账号或外部 MCP 验收 OpenCode。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 7508275f3667d8ef41ccafa5d94dc0bc7d2cb49c6a07267b5f126eb5916fdc08。

## Windows 交付

[构建 d69dfa1](https://github.com/tppioneer/Argus/actions/runs/50836118592) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.50/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.50/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[negotiated](evidence/ag-01/codex-negotiated.png)。模型响应由本地测试服务提供。
