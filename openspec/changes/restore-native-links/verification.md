# HIST-01 · 解除和恢复会话关联验收

开发基线为 main 的 7fb0bd3，分支版本为 Windows 0.6.0.220。

## 界面

在 Linux Chromium 的 1050 × 690 视口中挂载真实的 DetachDialog 与 ArchiveSpace 组件，使用临时模拟宿主和两条示例记录。

- 确认框显示会话标题、Agent、目录和恢复入口，初始焦点位于「取消」。取消没有提交请求。再次打开并确认，宿主收到一次 DetachNative。
- 「已解除关联」展示两条记录。按 Codex 搜索，点击「恢复关联」，宿主收到同一本地 ID 的 RestoreNative，随后刷新列表。核对结果提示和「查看会话」回调中的项目、会话 ID。清空搜索后剩余一条记录。
- 本项仅检查组件交互，未连接用户的 Agent 或真实项目。

## Go 服务

- TestNativeHistoryLink 在临时 SQLite 中保存解除状态，重开服务后读取摘要，核对归档预览和按原 ID、序号追加一条新增消息的结果。
- TestAgyHistory 通过本地 ACP 测试进程关联、解除、调用 RestoreNative，核对原线程、两条原消息及单个本地会话，随后在同一线程接续对话并收到测试回复。

## 构建与回归

- `npm ci` 和 `npm run verify` 通过。前端 37 项测试通过，13 个事件的契约回放一致。
- `go test -mod=readonly -count=1 ./...` 通过。另单独复跑 TestNativeHistoryLink 和 TestAgyHistory，均通过。
- PowerShell 版本说明检查通过。使用最终前端资源在独立临时目录运行 `scripts/windows/build.ps1 -UseExistingFrontend` 完成 Windows x64 交叉编译，校验 GUI 子系统、清单、图标和产品版本 0.6.0.220。
- 未在 Windows 实机运行 WebView2，也未连接真实账号。交叉编译仅用于验证，未发布安装包。
