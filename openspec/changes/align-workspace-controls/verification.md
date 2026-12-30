# UI-FIX-89 · 0.6.0.205

## 本地验收

在 Chromium 中运行 LiveWorkspace，使用隔离的 Wails 测试数据。1340 × 836 的浅色和深色界面均完成选择、取消与确认。Windows WebView2 单独由发布工作流验证。

| 问题 | 复现 | 修复后 |
| --- | --- | --- |
| #89 | 弹出层总宽 88px，标签只剩 26px | 两个选择器的弹出层均为 360px，标签区 298px。长项目名、目录和第二个 Codex 的安装路径可折行。可选中并用 Esc 收起。卡片的并发菜单仍为 208px。 |
| #90 | 项目行只有编辑 | 「移除」展示目标名称及目录。取消不调用移除，确认后仅目标项目从列表消失（3 → 2）。Go 主流程 TestRemoveAndReAddSubscribedProject 验证移除、重启及重新添加后的聊天恢复。 |
| #91 | 90%、100%、125% 下刻度中心与箭头中心最大水平差分别为 3.60、4、5px | 三档差值均小于 0.01px。前后跳转后点选第三条，当前刻度随之更新。 |

## 自动验证

- OpenSpec 严格校验、前端 npm ci 和 npm run verify 通过，共 33 项测试和 13 个连续契约事件。
- go test -mod=readonly -count=1 ./...、node --check frontend/scripts/live-journey.mjs、git diff --check 通过。
- Windows 主流程新增两个选择器的选项尺寸检查、侧栏移除确认再取消并进入编辑、上下箭头与刻度对齐检查。发布结果以当前提交的 GitHub Actions 为准。
