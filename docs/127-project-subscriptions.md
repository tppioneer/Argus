# 项目同步 · SYNC-01 至 SYNC-07

采用已确认的 Windows 项目同步原型。此处取代 112、125 中逐条导入、历史折叠、项目历史页签和仅 Codex 同步的默认入口。项目同步负责会话发现与索引更新。

## 交付顺序与验收

| 工单 | 验收 |
|---|---|
| SYNC-01 | SQLite 15。订阅持有项目、来源、安装、资料库身份和自动开关。索引按产品、原生库、线程去重。已有绑定保留。 |
| SYNC-02 | 原型 02 至 04。先按本地目录身份合并，再选来源和原生分组，支持半选、搜索、筛选、仅打开目录。 |
| SYNC-03 | Codex 项目、根与原生分组分页。OpenCode 读取本机 ACP 列表，缺少原生分组时按目录标识。 |
| SYNC-04 | DSH、Antigravity 使用原生库的 ACP 列表，ZCode 按工作区归组。独立报告安装、授权及列表限制。 |
| SYNC-05 | 原型 06 至 08、10。启动、打开项目、前台约 30 秒、后台约 5 分钟、手动刷新。单次刷新按来源合并，不并发重复扫描。暂停保留列表，手动刷新不改变开关。 |
| SYNC-06 | 原型 05 至 06。项目预览与查看全部按 [SB-01](133-sidebar-v3.md) 更新为十条和原地展开，按时间排序，过滤、搜索、翻页。新增蓝点，无弹窗跳转。打开后按需读取、复核来源和原线程。 |
| SYNC-07 | 原型 01。首次接入可跳过，项目加号提供两条路径。实机、隔离进程、模拟界面分别记录，Windows CI 通过后发布一个未签名体验版。 |

## 数据流与约束

Go 端扫描仅选定的已检测安装。Discovery 返回来源令牌、目录、分组依据、数量及范围警告。Apply 只消费宿主候选和自动开关，再核目录身份。Status 返回已保存范围和轻量行。Refresh 仅读取列表，合并新条目与标题、活动时间变化，未列出的记录保留。Open 复核资料库和线程，通过既有绑定读取可见消息。导入、查询和同步不发送模型请求、不接管原端执行、不授予文件或命令权限。用户的登录与模型可用性单独核对。

新安装不默认选择项目。选中项目后默认自动同步。一个目录内不同原生组独立保存，未分配会话不推测归属，Worktree 按目录区分。旧订阅只在原身份核实后延续。来源失效保留记录和可操作说明。Mock 仅使用本地样例，不启动外部 CLI。

## Wails 与数据契约

| 方法 | 约定 |
|---|---|
| `DiscoverSync({Agents, Project, Folder})` | 首次及加号传接入的产品，管理传项目 ID，目录匹配传系统选目录得到的 Folder 令牌。返回 Scan、Projects、Issues，来源有 Token、Agent、Label、Kind、Count、Selected。 |
| `ApplySync({Scan, Project, Folder, Tokens, Auto})` | 令牌在同一宿主内十分钟有效，事务创建或复用项目并合并索引。新增入口只追加，管理入口可缩小范围。返回首个项目 ID。仅打开目录沿用原有选目录和创建项目接口。 |
| `SubscriptionState()` | 返回 Projects 和 Rows。每条含 ID、Project、Agent、Title、Label、Kind、Updated、Fresh，已绑定时带 Session。时间为毫秒。 |
| `RefreshSubscriptions(project, manual)` | 空项目表示全局同步。单次按来源读取列表，按已保存的目录和来源匹配。只对新增或变更的索引写入，实际分页和可见范围由各 CLI 决定。 |
| `SetSyncPaused(project, paused)` | 持久化暂停或恢复。修订号变化后放弃未完成轮次的旧结果。 |
| `OpenIndexed(id)` | 核对安装、资料库、目录、原生 ID 后复用或建立绑定，返回本地会话 ID。已关联的会话在原端不可用时可看本地副本。 |

SQLite 15 的 project_subscriptions 按项目保存来源与修订号，session_index 保存会话摘要。原始线程标识和安装路径留在宿主侧。同步范围是未来要更新的来源集合，项目总数统计仍保留的会话。改选时临时未列出的原来源予以保留。定时刷新与交互发现串行，同一轮的不同产品并行。刷新未读取正文的条目只可按摘要检索。

## 覆盖范围

- Codex 支持时读取 project/list 和 thread/list，其他版本按目录归组。CLI、VS Code、App Server、exec 可见范围由本机账号决定。原生分组与根路径分开保存。
- OpenCode、DSH、Antigravity 通过 ACP session/list 提供有目录信息的会话。只展示能证明归属的分组。DSH 恢复上下文时不保证回放以往正文，Antigravity 需要原生库登录授权。
- [ZCode 桌面版](137-zcode-desktop.md) 只读查询个人会话库，按本机工作目录归组。独立包通过 session/list 查找交互式会话，单次最多请求 10000 条。远程服务及没有目录证据的项目不推断归属。没有原生项目列表的产品不能发现空项目。
- 首次引导沿用本机已有接入标记。Windows 使用系统目录选择器替代原型 09 的示例目录。旧版 Codex 本地索引兼容入口保留。独立 Mock 演练仍使用预置历史数据，不连接本机 CLI。

## 界面验收

以下为实际 React 组件在 Chromium 1360 × 862 的演练截图，Wails 数据由本机样例桥提供。Windows WebView2 截图由 GitHub Actions 两组 Codex 作业独立采集。

| 入口 | 项目与来源 | 更新与管理 |
|---|---|---|
| [首次接入](evidence/project-sync/1.png) | [初选两个项目、164 条](evidence/project-sync/2.png) | [统一列表](evidence/project-sync/5.png) |
| [加号](evidence/project-sync/3.png) | [目录匹配](evidence/project-sync/4.png) | [新增至 127 条](evidence/project-sync/6.png) |
| [状态菜单](evidence/project-sync/8.png) | [缩小范围至 111 条](evidence/project-sync/7.png) | [暂停](evidence/project-sync/10.png) · [深色](evidence/project-sync/dark.png) |

## 主流程记录

- OpenSpec 严格校验通过。前端计划校验、32 项测试和 13 个事件回放通过。Go 全包主流程和 go vet 通过。TestProjectSubscriptions 使用同一真实临时目录、五个来源和六条样例记录，验证取消一个分组、暂停、重启、恢复后原记录保留。
- Linux 隔离 CLI 配合回环模型。Codex 0.179.0 创建两条外部会话后通过独立 Argus 实例发现、同步、重复刷新，索引两条、正文零条。打开一条后仅建立一个绑定，读取过程没有新模型请求。
- DSH 0.3.0-rc.4 和 ZCode 4.2.0 在并行编译时首次安装检测超时，分开复验通过。两者均在外部创建会话，经项目发现、订阅和按需打开后切换模型续聊。回环请求携带原提问、首轮回复和追问。DSH 仅回传新一轮，ZCode 可回放两轮。
- 以上不代表真实云端账号已验证。OpenCode 与 Antigravity 的带历史登录库，以及五款桌面端与 CLI 的可见范围，仍需 Windows 本机复核。发布门禁和安装包以本次提交对应的 GitHub Actions 记录为准。
