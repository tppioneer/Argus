# AG-05 · OpenCode 新会话与旧线程并存

Windows x64 0.6.0.65 · [OpenSpec](../openspec/changes/opencode-acp/design.md) · [交互依据](64-viewshot-v2-review.md)

旧 run 线程依赖原模型和原生 ID，升级不能静默更换传输。

## 界面

会话菜单区分 OpenCode ACP 与兼容模式。按指定相对路径只读附上一份源码，队列、停止、恢复和待处理沿用当前会话。

## 服务和数据

ACP 使用独立目录、关闭项目配置、插件、工具与 MCP。每轮取得相同原生身份后提交输入，忽略恢复回放。仅确认终态可继续队列，命令不进入模型。

## 验收路径

在临时目录用官方 OpenCode 连接本机固定响应服务，交接、发送、附加文件、排队、停止和重开。新通道可延续原线程且来源关联可追溯。未核准的本机配置不随工作目录带入。

## 运行范围

Linux 官方 OpenCode 1.19.6 与回环 OpenAI compatible 响应服务已完成 TestOpenCodeACP。会话使用独立配置根和持久工作目录，关闭项目配置、自动更新、外部插件及原生工具，宿主按单条用户选择读取 64 KiB 内源码。会话按需加载或续接，历史用本机记录，不将旧消息重发。TestOpenCodeSession 覆盖原 run 路径和 Bot。Windows 验证单列，真实计费账号未使用。工具都被禁用，因此此通道无可批准的原生写操作。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 17a6fc850ca2f9d2cd0ba88d93c7072c0664a40816a2084322e9e21f7f725461。

Windows 官方 OpenCode 1.19.6 包经 npm SHA-512 验证，使用本机模拟模型的 [Windows 适配器测试](https://github.com/tppioneer/Argus/actions/runs/50853100314) 通过。此测试覆盖宿主与 CLI，不代表用户的付费服务。

## Windows 交付

[构建 fc57e4d](https://github.com/tppioneer/Argus/actions/runs/50853100349) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.65/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.65/Argus-Setup-Windows-x64.zip.sha256)

此构建保留作历史记录。单一安装的交接摘要在 0.6.0.69 恢复，建议使用 [0.6.0.71](21-windows-release.md)。
