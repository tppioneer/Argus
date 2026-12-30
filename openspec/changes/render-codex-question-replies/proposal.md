# HIST-88 · Codex 已回答问答回放

## Why

[Issue #88](https://github.com/tppioneer/Argus/issues/88) 报告 Codex 把已完成的交互答案作为一条用户消息写入历史。阅读原始协议文本需要手动区分问题、答案和内部标识。

## What Changes

- 在原消息位置按顺序展示只读问答，支持展开原文，提问导航显示首个问题。
- 实时、导入、重启和续聊复用同一个展示逻辑，附件和引用保持原样。

## Impact

只涉及 Codex 用户消息展示，不改变存储、原端一致性检查、待处理请求、Bot 或其他 Agent。
