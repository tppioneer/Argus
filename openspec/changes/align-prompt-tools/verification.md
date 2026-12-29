# FIX-81 · 主流程验证

## Chromium 组件验证

使用真实 UserMessage、CopyText 及主会话样式，在临时页面中挂载短提问、带附件说明的多行引导、折叠长提问和后续回复，模拟剪贴板和草稿接收端。

- 浅色与深色下，三种气泡右边缘和编辑按钮右边缘均为 1009 CSS px。两按钮为 25 × 25 px，复制在左，编辑在右。按钮顶部在对应气泡下方 4 px。
- 移出气泡进入图标、Tab 聚焦和 Enter 操作均通过。复制反馈前后各消息顶部位置未改变，折叠时传出完整原文，追加保留原草稿。

## 构建与宿主

独立工作副本中 npm ci、npm run verify（32 项测试、13 事件契约回放）、Go 主流程测试及 Windows x64 production 交叉编译通过。发布说明脚本三节齐全。Windows 原生回环验收在 frontend/scripts/live-journey.mjs 中新增按钮位置和实际输入框追加检查，结果以对应提交的 GitHub Actions 为准。未操作用户设备。
