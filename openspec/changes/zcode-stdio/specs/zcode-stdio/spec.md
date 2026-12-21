## ADDED Requirements

### Requirement: 独立 ZCode Protocol 的订阅和恢复
Argus SHALL 指定独立发行包 bin/zcode.mjs，检查程序版本、隔离目录、当前账号模型和订阅快照。诊断通过后可在独立会话与 Bot 做文本分析。

#### Scenario: 独立 ZCode Protocol 的订阅和恢复
- **WHEN** 通过子进程协议样例核对创建、订阅、答复、事件去重、恢复与停止
- **THEN** 只接受结构化终态。没有匹配的独立程序及有效隔离时只做诊断和历史回看。
