# GA-01 · 本机项目整理、跨项目搜索与会话管理

Windows x64 0.6.0.75 · [OpenSpec](../openspec/changes/live-catalog/design.md) · [交互依据](64-viewshot-v2-review.md)

UI-25 要求从多项目工作台按单号或内容找回原会话、决定、测试与交付回执，同时区分同一项目中的不同执行者。

## 界面

按 viewshot-v2 的 10、11 与 Q31、Q32，项目管理显示名称、图标、路径和分类计数，可编辑及隐藏。标题菜单提供置顶、更名、移回历史、移至项目与归档恢复。跨项目搜索按当前、历史及归档分组，命中显示来源与摘录。真实项目从本机目录登记。

## 服务和数据

独立会话库迁移至 v10，新增项目显示偏好。会话 JSON 可选展示位置、置顶和历史字段。整理只变更展示位置，继续沿用原项目、授权、工作树与 Bot 身份。搜索只读取本地快照和批次结果，不遍历磁盘，不启动 Agent。

## 验收路径

在两个本机项目间整理会话，重启后用项目、正文及问题单号查找，核对来源、决定与原始回执并返回会话。在原项目下继续，工作目录、决定及执行记录不变。历史和归档可找回，查找不发送消息

## 交互取舍和验证

依据 [viewshot-v2 10](https://github.com/tppioneer/Argus/blob/abe1d6dc958806c1889facd8651ba93fe02df9d7/design/screenshots/10-sessions.png) 与 [11](https://github.com/tppioneer/Argus/blob/abe1d6dc958806c1889facd8651ba93fe02df9d7/design/screenshots/11-search.png)。沿用 [Q31](54-project-catalog.md)、[Q32](55-session-menu.md) 的可恢复归档。项目加号直接打开 Windows 目录选择器，项目管理中可改图标、名称和可见性。隐藏项目仍可通过管理或搜索找到。不提供物理删除。

本地主流程 TestLiveCatalog 自 v9 结构迁移，检查备份及原有偏好，再登记第二个项目、编辑、移入历史、放回、置顶、跨项目整理并归档恢复。重开同一 SQLite 后按工作目录、展示项目名、单号、正文、决定、测试和 MR 回执查找，校验原线程及消息未改。使用固定会话资料。真实账户与企业 MR 不在此次证据内。

v10 首次打开后旧客户端无法直接读取新版会话库。如需对比旧版本，请使用独立 Windows 用户或先体验 .74 再升级。[GA-02](103-profile-upgrade.md) 保障自动迁移与本地快照恢复，暂缓手动备份恢复工具。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 821c0a68579f445d496c1d19d454c94f47c7bfe4589a5655de51b5c206338d00。

## Windows 交付

[构建 b13d1cc](https://github.com/tppioneer/Argus/actions/runs/50868232080) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.75/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.75/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[projects](evidence/ga-01/codex-projects.png) · [session-menu](evidence/ga-01/codex-session-menu.png) · [catalog-search](evidence/ga-01/codex-catalog-search.png)。模型响应由本地测试服务提供。

Windows WebView2 在同一批次中打开任务来源，重命名、置顶后按 #1055 搜索，返回带原始派发内容的子会话。核对本轮请求次数没有增加。Windows Go 主流程通过 TestLiveCatalog、TestFiveTaskIntegration 和 TestCodexConversation。Chromium 另用模拟宿主核对移动项目、名称修改、分项命令确认及集成勾选的调用参数。
