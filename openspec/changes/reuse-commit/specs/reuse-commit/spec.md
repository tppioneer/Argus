## ADDED Requirements

### Requirement: 沿用原提交直接补做 Git 动作
Argus SHALL 已核实的原提交显示短 SHA 与下一步，禁止已提交后再选提交前同步。沿用路径不发消息、不依赖模型连接、无新提交。

#### Scenario: 沿用原提交直接补做 Git 动作
- **WHEN** 在临时项目仅提交后沿用同一 SHA 推送，随后按已推送范围创建模拟 MR
- **THEN** 不新增模型请求，保留原提交，Git 每步分别记账。
