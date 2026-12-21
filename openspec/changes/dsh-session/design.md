## Context

AG-06 · DSH 可以续接 ACP 会话，却不会替宿主重放完整历史。失败的原生队列也可能保留输入。

## Goals / Non-Goals

本机 Agent 选择 DeepSeek Harness，使用独立 acp profile。项目 Bot 同一批可指定只读执行者，失败且旧输入去向不明时保留待核实。

## Decisions

只执行已发现的官方 npm 入口或原生程序。宿主使用独立 DSH_HOME 和补丁禁用工具与重试，每个线程固定目录。已确认停止才能单项重排。

## Risks / Trade-offs

原始项目不成为原生工作目录，模型不接触未选择的文件，消息和尝试按本地序号保留。

## Migration Plan

保留已有真实会话和 Mock 数据。先核对主流程，再发布 Windows x64。
