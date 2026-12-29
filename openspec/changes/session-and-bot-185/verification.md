# FIX-84 · Windows 0.6.0.185 验证

## 普通会话

- 代码核对发现旧实现会在读取 model/list 失败时提前返回。config/read 的模型名仍会显示，ModelIssue 为空会让普通扫描把结果长期当成成功。用户机器第一次列表请求失败的具体原因没有现场记录，不能推断一定超时。
- Codex 探测总预算 25 秒，其中目录最多 10 秒。目录不完整时只短期合并 2 秒内的重复请求，页面在约 2.3 秒后补查一次，保留手动重试。诊断只显示读取阶段、耗时和缓存状态。
- Chromium 运行产品前端，独立宿主样例先返回配置、再返回完整目录，未打开设置或发送消息。已打开的选择器自动恢复。一次拖动逐一显示低、中、高、极高、最大、超高、持续，释放后方向键退至超高，恢复默认后保留已知原生高档位置。按最新反馈去掉模型名，固定模型浮层实测高 79 CSS 像素。20px 轨道内保留 7px 刻度和 18px 圆钮。超高、持续或当前模型最高档显示流光，减少动态效果时停用动画。[流光实录](../../../docs/evidence/fix-84/shimmer.gif) · [超高](../../../docs/evidence/fix-84/ultra.png) · [浅色](../../../docs/evidence/fix-84/slider.png) · [920 × 720 深色](../../../docs/evidence/fix-84/narrow.png)
- Windows 工作流通过两个 Codex CLI 版本和隔离的回环服务验证。新进程跳过设置，先在首发、历史续聊和返回新建页面依次打开滑条，再读取脱敏探测记录。日志 Effort catalog 中 readyMs 从 WebView 导航开始累计，包含自动化操作间隔，不等于 RPC 延迟。配置、列表分项耗时单列，最后一次强制重查仅用于比较。结果以该提交的 Actions 日志为准。

## 我的 Bot

- [卡片菜单](../../../docs/evidence/fix-84/menu.png) · [删除确认](../../../docs/evidence/fix-84/cleanup.png) 使用模拟计数展示布局。
- TestArchiveBotHistory 在临时 SQLite 中创建 50 个任务及子会话，实际执行确认、后台本地归档、台面转换、重开数据库、查看结果和恢复一条记录。50 个均成功，保留的普通台面无已清理成员。后台不调用外部模型与原生归档接口。
- PreviewBotCleanup(project, bot, revision) 返回 Token、Block、Count、Skipped。提交 DeleteBotAndArchive(project, bot, revision, token) 时重算确认范围。未勾选仍使用 DeleteBot。BotCleanups() 的各项包含 ID、Name、Total、Pending、Archived、Skipped、Failed、Reasons。RetryBotCleanup(id) 仅处理失败项。

## 构建

npm ci、npm run verify（32 项通过，13 个契约事件一致）、go test -mod=readonly -count=1 ./... 和 Windows amd64 production 交叉编译通过。仅验证主流程，无真实用户账号操作。

## Windows 复核

[工作流 52566684066](https://github.com/tppioneer/Argus/actions/runs/52566684066) 的两项 Live conversation 均通过。0.172.0 和 0.179.0 的新建页分别显示 6 和 7 个轮询档位，首次探测分别耗时 72 和 82 ms。恢复的 gpt-5.4 在这两个测试目录中均未声明档位，展示原因与重查入口。返回新建页仍显示 6 和 7 档。验证使用真实 App Server 与回环服务，不代表用户机器或账号表现。

[首发前](../../../docs/evidence/fix-84/codex-effort-cold.png) · [原生持续档](../../../docs/evidence/fix-84/codex-effort-native.png) · [恢复历史](../../../docs/evidence/fix-84/codex-effort-resume.png)

该次工作流在 Mock 待处理返回时发现键盘焦点停在无操作的推理强度占位按钮上。保留真实会话中说明和重试入口，仅恢复静态占位的禁用状态。由 continuity 主流程检查返回输入框后的焦点、草稿、选区和阅读位置。
