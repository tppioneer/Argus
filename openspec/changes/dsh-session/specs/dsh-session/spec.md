## ADDED Requirements

### Requirement: DeepSeek Harness 持久分析与单项重试
Argus SHALL 本机 Agent 选择 DeepSeek Harness，使用独立 acp profile。项目 Bot 同一批可指定只读执行者，失败且旧输入去向不明时保留待核实。

#### Scenario: DeepSeek Harness 持久分析与单项重试
- **WHEN** 在本地 Messages 端点检查真实 DSH 发出零工具请求、接收语义回复、重开原生线程和独立分析回执
- **THEN** 原始项目不成为原生工作目录，模型不接触未选择的文件，消息和尝试按本地序号保留。
