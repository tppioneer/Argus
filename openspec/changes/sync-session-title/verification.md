# Windows .180 · FIX-79 验证记录

## 主流程

- 在独立构建副本执行 npm ci、npm run verify。通过计划校验、TypeScript、Vite、32 项前端测试和 13 个契约事件回放。go test -mod=readonly -count=1 ./... 通过。Windows amd64 production 交叉构建通过。release-notes.ps1 验证了三段发布说明。
- Codex 官方 CLI 0.172.0 和 0.179.0 使用临时 CODEX_HOME 和本地模型回环。TestCodexConversation 在同一原线程上先对索引改名，再次同步并核对别名清空。首次打开后同步另一个名称，再只改本地名称。归档与恢复后分别核对本地和原端标题、线程 ID 及模型调用次数。
- OpenCode 1.19.6 的 TestOpenCodeSession 和 TestOpenCodeACP 通过。另用临时项目和独立用户目录实测 1.19.6 与 2.6.7 的本地原生服务，两版均由 Go 适配器更新并独立 GET 回读中文名称。
- ZCode 4.2.0 的 CLI 运行时在已有线程改名后重启服务，session/list 返回新标题。TestZCodeDesktop 使用实际 JS 运行时和本地回环模型，Linux 用临时 overlay 提供桌面安装路径与版本。通过同步索引改名、首次打开、重启 Argus 服务、刷新历史、核对标题并在原线程续聊。
- DSH 和 Antigravity 只核对现有命令及 ACP 能力，不发起改名写入。未修改真实用户数据或调用外部模型。

## Windows 与实机

Windows CI 在 WebView2 普通对话中检查范围默认未选，勾选后采集 codex-rename-scope，保留后续流程所用的原名称。原端改名由对应适配器主流程验证，结果见该提交的 Actions 记录。桌面客户端自有列表缓存、其他版本或企业定制版仍需现场确认，必要时刷新列表。版本、账号、来源与线程状态不满足条件时请使用本地名称。

首次 Windows CI 的 OpenCode Run 在写入前未能核对原线程，ACP 正常。初版提示不足以区分服务启动、读取与工作目录差异。补齐目录传递和只读就绪等待，保留身份检查。两个版本的本地真实服务改名与回读复测通过，Windows 结果以修订提交对应作业为准。
