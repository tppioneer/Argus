# Windows .178 验证记录

临时 Git 仓库已核对独立会话的工作区、线程和轮次参数，修改后原工作目录仍保留本地未提交内容。使用两份临时 SQLite 数据库验证 ZCode 任务归档与恢复。对照大于 100 KiB 的 UTF-8 工作树文件，预览相对路径与绝对路径定位均通过。台面归档验证保留另一台面的成员关系。

- #75 在 Linux 临时 Git 项目中，使用官方 Codex CLI 0.179.0 进程与本地 Responses 回环。通过临时 Go overlay 复用 TestCodexConversation 的宿主和模拟服务，执行 new、send、close、resume、send。三次模型请求均返回，核对原生 rollout 中的线程和 cwd、Git 实际检出分支与会话记录。原项目为 main。受控修改另由 TestStandaloneWorkspace 验证。
- #71 TestZDesktopProjectHistory 在同一测试配置下建立 CLI 和 v2 任务库，核对首次发现、按项目发现、任务归档和恢复。未读取用户本机 ZCode 4.2.1 数据，仍需复核现场索引字段和实际同步结果。
- #76 TestTaskWorkspace 在当前工作树中核对 112500 字节源码链接和第 12 行。Windows 盘符路径由 Windows CI 同一主流程覆盖。
- #74、#73、#72 在 Chromium 1340 × 836 加载产品 LiveWorkspace，以临时 Wails 桥接夹具测试。明暗两种主题下续聊反馈和请求同步出现，提交后结束。完整卡片确认归档调用 ArchiveBoardSession，紧凑卡片取消关联仅调用 SaveBoard。新建和已有行在默认及悬停下均为 33 px 高，图标及标题距左侧分别为 27、52 px。TestBoardMembership 核对实际 SQLite 事务。
- 前端构建、32 条主流程、13 个连续契约事件、Go 主流程和 Windows x64 交叉构建。发布以 main 同提交的 Windows Actions 结果和预发布标签为准。未使用线上模型或用户账号，无护栏场景及边界单测。
