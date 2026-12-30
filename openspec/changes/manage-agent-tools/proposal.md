# 工具与技能 · 原生安装与核验

## Why

用户希望在 Argus 选定目标 Agent 和项目后安装一次，退出 Argus 也能在原生客户端使用。PR #87 的预研发现临时参数可能遮蔽用户配置，第三方技能工具还可能写入跨产品共享目录。需要准确展示安装去向和影响，并能独立确认结果。[五款目标矩阵](../../../docs/145-agent-tools-review.md)

## What Changes

- 延续「设置 → 工具与技能」整窗入口。统一发现原生 MCP、Skill、插件及其来源。服务按实际安装与项目管理，普通会话直接使用 Agent 的原生环境。
- 复用 MCP Registry、skills.sh、GitHub 与原生插件市场。按来源采用官方管理接口、原生页面、受控目录复制或受支持的安装工具。包准备、注册、登录、发现和运行分开核对。
- 支持复制安装提示词和独立普通 Agent 智能安装。计划、执行确认、结果核对分开。支持跨 Agent、多目标部分成功、更新及卸载。
- 取消旧草案的独立运行配置库、按会话注入、配置继承计算、通用文件改写器与常驻网关。保留原生消息引用、执行隔离、R6 主控按工具授权和强制委派。

## Capabilities

### New Capabilities

- `agent-tool-delivery` — 整窗设置、原生发现、市场接入、安装、维护、智能协助与独立核验。
- `agent-tool-references` — 原生命令、技能、插件来源、文件与会话内引用。
- `bot-query-authorization` — 用户逐项批准的主控业务查询与独立执行授权。

### Modified Capabilities

历史变更尚未归档为正式规范，增量由上面三项承载。[主控编排](../add-bot-mcp-orchestration/specs/bot-mcp-orchestration/spec.md)与[强制委派](../refactor-bot-conversations/specs/bot-delegation/spec.md)按新版 R6 补充。普通安装、普通会话完全权限与 Bot 授权互不推导。

## Impact

影响设置中心、项目筛选、原生能力检测、安装适配、普通安装会话、引用、最小审计和 Bot 查询代理。原生变更会影响 Argus 外部使用，执行前必须预览。当前只更新规划，不修改代码、数据库、冻结原型或发布版本。[工单](tasks.md) · [技术设计](design.md) · [验收](verification.md)
