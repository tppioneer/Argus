## Context

ISSUE-04 · [问题 #4](https://github.com/tppioneer/Argus/issues/4) 已有明确提交号的交付仍要求模型生成说明。

## Goals / Non-Goals

已核实的原提交显示短 SHA 与下一步，禁止已提交后再选提交前同步。沿用路径不发消息、不依赖模型连接、无新提交。

## Decisions

在提交入口重新比对 HEAD、路径、分支、远端、干净状态、来源任务与回执。沿用提交时直接进入持久化 Git 阶段，沿用原文件摘要。新改动仍按会话请求说明。

## Risks / Trade-offs

不新增模型请求，保留原提交，Git 每步分别记账。

## Migration Plan

保留已有真实会话和 Mock 数据。先核对主流程，再发布 Windows x64。
