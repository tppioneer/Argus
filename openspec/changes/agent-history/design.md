## Context

AG-01 · UI-16 和 P02 要求设置中核对安装、登录、模型、历史来源。沿用已设计的第二执行者 OpenCode。保持真实与 Mock 数据隔离。

## Goals / Non-Goals

新会话可切换 Codex 和 OpenCode。设置查看原生诊断，配置 OpenCode 默认 provider/model 和本地 Codex 历史扫描范围。历史默认折叠，可移到项目列表。

## Decisions

复用 Agent 发现与能力接口，检测 OpenCode run 的 JSON、pure 和会话参数。宿主以标准输入发消息，禁用工具和项目配置。记录原生会话 ID 与回执。SQLite v9 保存偏好，历史仅手动按已登记的本机项目读取，去重导入副本，不双向同步。

## Risks / Trade-offs

同项目按最近会话混排。无原生能力时禁用相关操作。导入不改原有会话文件、不复制登录凭据、不自动连接模型。

## Migration Plan

保留已有真实会话和 Mock 数据。先核对主流程，再发布 Windows x64。
