## ADDED Requirements

### Requirement: 结构化阅读
客户端 SHALL 保持 V2 阅读密度及最大 768px 阅读宽度，组织 V3 消息和工具摘要。
#### Scenario: 回看长会话
- **WHEN** 用户展开早期轮次、长消息、工具或代码
- **THEN** 可以查看保留的原文，复制代码、切换换行并返回最新消息
- **AND** 保留 Markdown 表格、来源和文件操作，不在流式更新时夺取阅读位置
