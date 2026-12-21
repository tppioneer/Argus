## Context

ISSUE-08 · [问题 #8](https://github.com/tppioneer/Argus/issues/8) 的子会话把程序拼装的提示词当成用户原话。

## Goals / Non-Goals

派发卡片按问题单、验收点、依赖结论和业务要求分组，隐藏空分组。保留完整指令入口。普通手写内容仍标为「你」。

## Decisions

把派发时的范围快照随消息保存，模型输入沿用原指令。旧子会话仅匹配第一条带旧派发格式的消息，不把后来手写消息认作派发。

## Risks / Trade-offs

来源清晰，空依赖不展示，权限与执行不受影响。

## Migration Plan

保留已有真实会话和 Mock 数据。先核对主流程，再发布 Windows x64。
