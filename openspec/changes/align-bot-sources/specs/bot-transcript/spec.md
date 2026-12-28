## MODIFIED Requirements

### Requirement: 来源与结论共同阅读
Bot SHALL 保持主控总结的来源编号和对应结论连续可读。

#### Scenario: 阅读一至三个来源
- **WHEN** 当前行余量不足
- **THEN** 句尾与常用引用组共同换行，不上浮、不拉高行距

#### Scenario: 多来源跳转
- **WHEN** 用户在窄窗口查看较长引用组并选择一个编号
- **THEN** 允许在编号之间换行，保留焦点提示和原子会话跳转
