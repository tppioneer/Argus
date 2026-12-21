## Context

ISSUE-07 · [问题 #7](https://github.com/tppioneer/Argus/issues/7) 中仅凭自动生成的分支名无法判断所选任务。

## Goals / Non-Goals

在选择与最终确认中按行列出任务名、验证范围修订、原单与关联单。无单号显示来源摘要，未纳入验证的补充项独立标识。保留分支、目标和差异。

## Decisions

按会话和任务标识关联 GitPreview 与批次版本。任务范围变化后重置核对，重新确认前不能继续提交。未核对的新增项不计入已验证范围。

## Risks / Trade-offs

每行能独立辨认任务，原验证及差异仍可查阅。

## Migration Plan

保留已有真实会话和 Mock 数据。先核对主流程，再发布 Windows x64。
