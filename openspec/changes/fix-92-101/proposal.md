## Why

用户反馈了 8 项体验与权限问题：#92 首次打开同步会话时列表全量置灰并闪出重复行；#93 深色模式下「立即引导」按钮过浅；#94 初次设置中单项目目录仍展开 Codex 空分组与「未分配项目」；#95 首次启动自动注册空 `conversation` 默认项目；#96/#99/#101 缺少初次设置一键开启完全访问 / YOLO 与按 Agent 配置新会话默认权限，且 Antigravity 需接入 `--dangerously-skip-permissions`、ZCode 需按协议能力适配 4.2.4；#98 推理强度按钮宽度随字数跳动并附带冗余回退提示。

## What Changes

合并为单张工单 `FIX-92`（Windows `0.6.0.207`）统一交付：去重并局部显示同步会话打开状态、提升深色「立即引导」对比度、固定推理强度文字区为 `2em` 并精简轮询提示、按不同 Codex 项目 ID 数量合并或分组展示、延后默认目录注册到显式操作并在 SQLite v20 清理空默认项目、贯通首次设置一键 YOLO 与设置页默认权限（含 Antigravity CLI 启动参数与 ZCode 协议快照探测）。

## Impact

- 后端：`View.IndexID`、`SubscriptionSource.Origin`、`UseDefaultProject`、SQLite `codex.db` v20 升级清理、`ProductModels.DefaultAccess`、`Installation.AccessIssue`、`Command.Access="native"`、`agy --dangerously-skip-permissions`、`zPeer.probeAccessModes`。
- 前端：`SyncPicker`、`LiveProjects`、`LiveProjectPage`、`EffortPicker`、`Setup`、`AgentHistory`、`ProductDetail`、`ProductCenter`、`SessionAccess`、`LiveWorkspace` 及相关主题样式。
