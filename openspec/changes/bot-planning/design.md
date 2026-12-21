## Context

BOT-02 · UI-06 要求把用户来源、模型建议和执行许可分开，保留每次拆分与调整依据。

## Goals / Non-Goals

每行输入一个标题，主控只读核对后返回分组、逐项验收点和依赖。可自然语言调整。确认页列出仓库、任务、来源规则、远端、显式目标和动作上限，默认只分析。

## Decisions

真实库 v7 以 bot_batches 记录单项目目标与单调修订，bot_revisions 留存每次快照。使用独立只读 Codex App Server 及 outputSchema 规划，来源引用采用从 1 起的行号，依赖只能指向更早的任务。计划与原生执行同事务登记。

## Risks / Trade-offs

原单均有验收点，确认前没有执行者会话，迟到响应不能覆盖新版。确认仅记录权限上限，实际操作仍检查可用能力。

## Migration Plan

保留已有真实会话和 Mock 数据。先核对主流程，再发布 Windows x64。
