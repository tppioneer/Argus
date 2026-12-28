# UI-DISPLAY-01 · 0.6.0.167 验证记录

## 本地验证
- 依照 V2 的阅读对比、显示页和拖动稿复核。在 1340 × 836 的 Chromium 页面运行本次工作区组件，使用固定的会话与 Bot 数据。100% 时正文列宽 768 px。对用户消息和回复段落实测紧凑 14 / 22.75、均衡 15 / 24.375、大字 16 / 26，项目栏与输入框保持 14 px。
- 切换 90%、100%、110%、125% 缩放。110% 时，按 266 逻辑像素计算的项目栏显示宽度约 292.6 px，向右拖动 60 px 后约 353.1 px，双击后约 292.6 px。会话权限下拉与触发器左侧对齐，垂直间距 6 px。Bot 消息和用户气泡均衡档与普通会话一致。
- Mock 主流程选择紧凑并填写 1180 × 700，保存后重新打开页面，验证字号、行高和指定尺寸仍保留，随后恢复本页默认。浏览器存储仅用于预览。
- npm run verify 覆盖类型、构建、32 项主流程测试与 13 个连续契约事件。Go 主流程包含 SQLite 升级、偏好及窗口位置保存后重开。交叉编译 Windows x64 生产入口。

## Windows 复核入口
以本提交的 Actions 结果为准。Windows 产物 Argus-Windows-captures 中的 display-fixed 与 reopened 对应设置指定尺寸和重启。Argus-Codex-conversation 中的 codex-display、codex-display-dark、codex-display-drag、codex-resume、codex-bot-markdown 分别覆盖显示页、深色指定尺寸、拖动、普通会话与 Bot。使用真实 Wails 和 WebView2 客户端，Codex 响应由本地回环服务提供。物理多显示器切换、混合 DPI 仍需单独实机验证。
