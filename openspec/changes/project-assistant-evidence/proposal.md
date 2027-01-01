# PA-11 · 项目助手 V4

## Why

现有助手最多检查最近 24 份摘要，难以回答过去的决定及当前代码是否已有实现。用户日常在普通会话中工作，需要在写需求、并发修改时减少查找和返工。

## What Changes

按项目另行开启只读检索。按需响应仅显式查询，主动协助本机发现复用与改动重叠。保留旧项目关闭读仓时的 V2.1 摘要流程。取消转交 Bot 和自动托管。

## Capabilities

### Modified Capabilities

- project-assistant · 增加证据、草稿引用及并发协调。

## Impact

影响 Live 项目配置、助手问答、普通输入框、受管工作树与本地 SQLite。Mock 不接触用户项目。见[设计](design.md)和[分期](tasks.md)。
