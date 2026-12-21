## Context

ISSUE-06 · [问题 #6](https://github.com/tppioneer/Argus/issues/6) 中打开 Bot 后外层导航仍指向上一会话。

## Goals / Non-Goals

我的 Bot 单独高亮，标题栏显示绑定项目及当前助手。普通会话恢复自己的路径和高亮，切换历史批次不会改变绑定。

## Decisions

由实际选中 Bot 向工作区提供名称和所属项目，使用渲染前同步。保持会话草稿和项目选择数据独立。

## Risks / Trade-offs

面包屑、输入区和侧栏与当前页面一致。

## Migration Plan

保留已有真实会话和 Mock 数据。先核对主流程，再发布 Windows x64。
