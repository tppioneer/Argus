# AG-06 · DeepSeek Harness 持久分析与单项重试

Windows x64 0.6.0.66 · [OpenSpec](../openspec/changes/dsh-session/design.md) · [交互依据](64-viewshot-v2-review.md)

DSH 可以续接 ACP 会话，却不会替宿主重放完整历史。失败的原生队列也可能保留输入。

## 界面

本机 Agent 选择 DeepSeek Harness，使用独立 acp profile。项目 Bot 同一批可指定只读执行者，失败且旧输入去向不明时保留待核实。

## 服务和数据

只执行已发现的官方 npm 入口或原生程序。宿主使用独立 DSH_HOME 和补丁禁用工具与重试，每个线程固定目录。已确认停止才能单项重排。

## 验收路径

在本地 Messages 端点检查真实 DSH 发出零工具请求、接收语义回复、重开原生线程和独立分析回执。原始项目不成为原生工作目录，模型不接触未选择的文件，消息和尝试按本地序号保留。

## 实测与安装

npm 全局安装 @deepseek-ai/dsh，使用本机 Node 和 DEEPSEEK_API_KEY。宿主不读取或写入密钥内容。自动识别 npm 根下的官方 bin.js，直接交给 Node。独立入口需要同样能核验工具定义。按 dsh-base、dsh-acp-app 的实际插件定义摘要识别已核准布局，未知布局只展示诊断。0.3.0-rc.4 可用，版本号本身不授予权限。
Linux 真实 CLI 连接本地 /v1/messages，使用固定语义响应。核对首发和原线程续接，测试端检查请求模型与工具列表。未访问公网模型。DSH 原生许可请求一律返回取消，文件只由宿主按用户明确选择提供。失败后无法证明远端队列已清空时不提供重试。收到确认停止后，原任务可手动重排，保留之前的结果与独立工作树记录。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 09e00a24ca0b23f03ddd2789cb860a468352dd034e2b88cfb718c3291a400cd3。

## Windows 交付

[构建 917eb88](https://github.com/tppioneer/Argus/actions/runs/50853804866) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.66/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.66/Argus-Setup-Windows-x64.zip.sha256)

此构建保留作历史记录。单一安装的交接摘要在 0.6.0.69 恢复，建议使用 [0.6.0.71](21-windows-release.md)。
