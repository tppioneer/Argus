## Why
本机工作台在创建项目时提前写库，附件入口依赖 Agent，且后台会话需要切换后才能归档。按 #13、#12 修复。

## What Changes
- 分离选目录与创建，恢复六图标和名称。
- 统一附件、单 Agent 新建会话和按 ID 整理会话，归档仅在归档与回收展示。

## Impact
Windows 本机工作台、Wails Live 服务、既有 SQLite 表和 Windows 验收。保持 Mock 数据隔离。
