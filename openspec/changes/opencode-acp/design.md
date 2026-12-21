## Context

AG-05 · 旧 run 线程依赖原模型和原生 ID，升级不能静默更换传输。

## Goals / Non-Goals

会话菜单区分 OpenCode ACP 与兼容模式。按指定相对路径只读附上一份源码，队列、停止、恢复和待处理沿用当前会话。

## Decisions

ACP 使用独立目录、关闭项目配置、插件、工具与 MCP。每轮取得相同原生身份后提交输入，忽略恢复回放。仅确认终态可继续队列，命令不进入模型。

## Risks / Trade-offs

新通道可延续原线程且来源关联可追溯。未核准的本机配置不随工作目录带入。

## Migration Plan

保留已有真实会话和 Mock 数据。先核对主流程，再发布 Windows x64。
