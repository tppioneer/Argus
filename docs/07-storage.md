# Windows 本地存储 · SQLite v1

本期已实现 [Go 存储服务](../internal/storage/service.go)、[初始迁移](../internal/storage/migrations/001.sql)、[读写接口](../frontend/src/contracts/local.ts)和[前端装配](../frontend/src/client/workspace.ts)。本地配置和恢复记录使用真实 SQLite。记录中的 Codex 回复、项目变更、验证输出和报告路径仍为模拟数据。[Wails 窗口](../main_windows.go)通过[专用绑定](../internal/storage/bindings.go)提供五个本地数据方法。

## 文件归属

Windows 启动时由 Go 的 `os.UserHomeDir()` 解析当前用户目录，首次打开自动建目录。前端无权指定数据根目录。

```text
%USERPROFILE%\.argus\
├── db\
│   ├── argus.db          SQLite 主文件
│   ├── argus.db-wal      SQLite 管理的写前日志，按需出现
│   └── argus.db-shm      SQLite 共享内存文件，按需出现
└── log\
    └── argus.log         服务启动记录，使用 UTC
```

此阶段只创建 db、log 两个子目录。Markdown 正文保存在 SQLite，示例路径只作显示，不生成报告文件。以后真实导出再增设 reports。日志不写入会话正文、目录名称、账号、凭据或 SQL 参数。SQLite 文件本身未加密，遵循 Windows 用户目录权限。不要把凭据或访问令牌存入偏好、日志和快照。

## 业务分界与表结构

数据库使用 `modernc.org/sqlite`，无需 CGO。外键、WAL、单写连接、5 秒忙等待。首次启动在事务内执行 001.sql、[002.sql](../internal/storage/migrations/002.sql) 及 [003.sql](../internal/storage/migrations/003.sql)，版本提升到 3。现有版本 1 或 2 的数据库先备份，再执行尚未应用的迁移。后续变更通过递增迁移处理。只允许一个宿主持有工作区写入权。

| 表或视图 | 主键、主要列和关系 | 使用位置 |
| --- | --- | --- |
| ui_settings | 单行 id=1。theme、sidebar_collapsed、continuous_summary、last_project_id、last_session_id、last_model_id、updated_at | 主题、侧栏和上次定位。默认跟随系统，侧栏展开。上次选择仅作提示，恢复时重新匹配可用对象 |
| mock_runtime | 单行 id=1。seq、serial、codex、clocks、extensions、saved_at | 全局事件序号、标识生成、连接样例和各轮次的模拟进度 |
| mock_projects | id，唯一 position，data | 最近项目排序和模拟工作区基线 |
| mock_sessions | id，project_id 外键，thread_id 唯一，position，data | 项目索引按 project_id 和 position 取会话。data 存模型、阶段、请求和当前结果 |
| mock_messages | id，session_id 外键，position，data | 会话内按顺序恢复消息和工具记录 |
| mock_reports | id，session_id 外键，version，data | 同会话版本唯一。保留正文、来源、基线和文件范围 |
| mock_outcomes | turn_id，session_id、report_id 外键，position，data | 由修复轮次定位当时的报告、差异与验证输出 |
| mock_receipts | command_id，唯一 position，data | 记录已成功意图的参数指纹和回执。模拟工作区重开后仍可核对 |
| mock_pending（视图） | 从等待中的会话投影 session_id、project_id 和 request | 待处理与对话共用一项请求，避免维护第二份计数 |

```mermaid
erDiagram
  mock_projects ||--o{ mock_sessions : contains
  mock_sessions ||--o{ mock_messages : displays
  mock_sessions ||--o{ mock_reports : produces
  mock_sessions ||--o{ mock_outcomes : records
  mock_reports ||--o{ mock_outcomes : identifies
```

`data` 是对应契约对象的 JSON。会话主行剔除已进入子表的消息、报告和历次结果。ID、版本、排序和外键单独建列，避免按标题或文件名匹配。UI 偏好与样例工作区互相独立。

## 服务接口

| TypeScript 调用 | 参数与结果 | 时机 |
| --- | --- | --- |
| LoadPreferences() | Promise&lt;Preferences&gt; | 进入应用读取主题、侧栏、专注偏好、最近项目、会话和模型 |
| SavePreferences(value) | 完整 Preferences，返回 Promise&lt;void&gt; | 明确应用偏好或变更定位后保存。不保存未提交的输入、焦点和临时选项 |
| LoadWorkspace() | Promise&lt;string&gt;，新安装返回空字符串 | 读取同一事务状态的恢复记录，按契约重建 Mock |
| SaveWorkspace(checkpoint) | 版本 1 的内部 JSON 字符串，返回 Promise&lt;void&gt; | 将状态、消息、审批与回执一起提交。界面无导入任意 JSON 的入口 |
| SaveSettings(value, checkpoint) | Preferences 与内部 JSON，返回 Promise&lt;void&gt; | 设置中心将偏好与模拟工作区合并为同一事务 |

Go 宿主启动后调用 `storage.Open()`，只将以上五个方法接到前端。宿主负责在退出时调用 `Close()`。界面通过 `openWorkspace(local)` 取得 `port`、`preferences`、`savePreferences` 和 `saveSettings`。Mock 推进器只在装配层持有，不暴露给业务组件。TypeScript 与 Go 两端用同一组正常交互数据核对。Windows CI 另行启动实际应用验证保存与重开。

## 提交顺序与规模限制

1. 客户端串行处理用户命令与模拟推进。先在临时 Mock 生成下一状态，再调用 [保存 SQL](../internal/storage/save.sql)。事件在事务成功后发布。
2. SQLite 在一次事务中替换小规模的模拟工作区。单独的 SaveWorkspace 仅操作 mock_ 表，SaveSettings 同时更新 ui_settings。命令执行进度和回执与业务对象一起落库。
3. 重新打开时，[读取 SQL](../internal/storage/load.sql) 按存储顺序组合消息、报告、结果与回执。加载状态不会触发分析、批准或测试。真实 Agent 的有效会话与授权仍应由将来的宿主核实。
4. 这个实现适合首版小规模样例。每次提交会重建模拟数据，不能直接用作生产流式写入策略。真实接入前应以项目、会话和轮次为单位增量写入，批量合并文本分片，保留独立的生产表和迁移路径。禁止将模拟记录升级为已获授权的真实任务。

## 验证

只做正常主流程。前端用例完整提交问题、方案和单次命令，在适配器上保存并正常恢复。Go 用例使用临时用户目录、新建真实数据库，保存同一份样例和偏好，关闭并重新打开核对内容。验证不会接触实际用户目录和业务仓库。

```powershell
go mod verify
go test -mod=readonly -count=1 ./...
```

## B01 · 扩展数据

工作区保存时取出明确投影的字段，将其余顶层快照字段按 JSON 对象写入 mock_runtime.extensions。读取时从该对象开始，用索引表及运行记录重建受控字段，保留空数组、布尔量和子会话关联。与项目、会话和回执在同一事务提交。升级前已保存的项目、会话、报告、回执与偏好不改。升级后旧版不识别版本 2，禁止用旧程序回写。

首次 B01 Windows 运行发现旧投影未存储 relay，页面可见但 SQLite 中没有批次。首包产生的历史子会话仍可从项目打开，缺失关联不按同名标题猜测。修正后通过 Go 主流程正常保存并重开，Windows 脚本另行核对三项来源和重启前后的检查点。

## M02 · 升级前快照

从版本 1 或 2 迁移时，在写事务开始前用 SQLite 自身生成独立快照，不直接复制正在使用的主库。快照命名和手动恢复步骤见 [Windows 安装与恢复](21-windows-release.md)。恢复时不会启动真实工作或重放批准动作。

## Q08 · 数据库版本 3

在 ui_settings 追加 continuous_summary 整数列。0 为工作间隙提示，1 为持续显示摘要。默认 0。Go 的 ContinuousSummary 和 TypeScript 的 continuousSummary 均为布尔值。所有偏好共用 LoadPreferences、SavePreferences，无新绑定。已查看文件和选中行、暂缓的提醒标识与草稿均不写入数据库。现有版本 1、2 分别备份为 argus-v1-*.db、argus-v2-*.db。升级前备份和正常恢复过程由 Go 主流程覆盖。

### Q30 · 跨页设置保存

LocalData 新增 SaveSettings(Preferences, string)。含业务配置的保存操作复用 SaveWorkspace 的校验和写入 SQL，同时在该事务内更新 ui_settings。只更改界面偏好仍使用 SavePreferences。新默认项放入 mock_runtime.extensions 的 desktop 字段，不变更数据库版本。参见[设置中心](53-settings-center.md)。

## Q33 · 旧版数据演练

[安装、迁移和快照恢复](56-upgrade-profile.md)使用一次性目录内的 v2 库和模拟契约检查点。校验完整 JSON 及偏好。校验工具独立构建，不注册到 Wails，不改 schema。

## Q35 · 迁移与版本提示

[启动提示](58-startup-recovery.md)使用 Go 内部错误分类。先读取用户版本，再启用 WAL。发现不受支持的版本即停止初始化。保持 v3 数据、迁移前快照及恢复步骤不变。
