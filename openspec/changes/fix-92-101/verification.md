# FIX-92 · 0.6.0.207

## 自动验证

- 前端：`frontend` 目录执行 `npm ci` 与 `npm run verify`，覆盖计划校验、TypeScript 严格编译、Vite 打包、35 项主流程测试（含同步会话去重、Codex 单/多项目分组判定、默认权限继承与单次覆盖、各 Agent 标签与 YOLO 资格）与 13 条连续契约事件回放。
- Go：`go vet -mod=readonly ./...` 与 `go test -mod=readonly -count=1 ./...` 全部通过，包含：
  - `TestDefaultProjectExplicitAndUpgradeCleanup`：验证首次启动不自动注册默认目录、`UseDefaultProject` 幂等注册、移除后重启不恢复、以及 v19→v20 升级清理空默认项目且保留用户同名 `conversation` 仓库。
  - `TestAgyDefaultYoloAndSingleOverride`：验证 `--dangerously-skip-permissions` 帮助参数探测、保存默认 YOLO 自动启用独立参数进程、单次覆盖 `native` 与设置页关闭后均使用不带免审批参数的新进程。
  - `TestZCodeProbeAccessModesFor421And424`：验证隔离探测会话上 `session/setMode` 与 `session/subscribe` 对 4.2.1 回归与 4.2.4 的双向权限切换核验。
- 脚本与发布校验：`node --check frontend/scripts/live-journey.mjs`、`scripts/windows/release-notes.ps1 -Version 0.6.0.207` 与 `git diff --check` 通过。
- Windows 宿主、两版 Codex 实机回环与 Pre-release 四附件核验以推送到 `main` 后的 GitHub Actions 运行结果为准。
