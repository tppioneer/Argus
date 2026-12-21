## Context

AG-10.1 · Windows 新工作树可能按 Git 配置检出 CRLF。ZCode 4.2.0 的会话协作模式和独立权限字段也分别变化。

## Goals / Non-Goals

保留用户确认的文件内容与命令，并在 ZCode 诊断中按实际权限显示能否只读分析。

## Decisions

仅创建任务工作树时识别 Git 换行转换，写前再次精确核对。ZCode 仅在隔离工作目录发送无工具请求，核对 settings.permission.mode 和订阅快照，拒绝原生操作。

## Risks / Trade-offs

严格保留内容和工作树的二次校验，真实程序与模拟模型的证据分别记录。

## Migration Plan

保留已有真实会话和 Mock 数据。先核对主流程，再发布 Windows x64。

实际 4.2.0 子进程冷恢复后重新编号。以当前进程恢复快照的 eventSeq 订阅，再核对订阅快照，旧回复留在本地。仅在当前线程、执行与新回合内接收后续事件。
