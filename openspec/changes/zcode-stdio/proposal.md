## Why

独立发行版使用严格 NDJSON，不能用 ACP 或 Codex 握手，也不能用非交互 prompt 兜底。

## What Changes

指定独立发行包 bin/zcode.mjs，检查程序版本、隔离目录、当前账号模型和订阅快照。诊断通过后可在独立会话与 Bot 做文本分析。

## Impact

按官方源码 82a618d 的独立包结构、ZCode Protocol 1 与 session 系列方法实现。新建与恢复重复指定禁用工具、无 MCP 与隔离工作目录，按会话和序号消费事件。问答绑定原请求，工具授权返回拒绝。
