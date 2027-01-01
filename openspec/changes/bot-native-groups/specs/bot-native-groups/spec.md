## ADDED Requirements

### Requirement: 一个 Bot 一个逻辑项目
系统 SHALL 按可信的批次、任务、会话关系收纳子项，在普通侧栏排除已收纳子项，在搜索、Bot 和工作台保留访问路径。
#### Scenario: 多次派发
- **WHEN** 同一 Bot 的多段对话产生多个批次
- **THEN** 归到同一入口，保留原工程目录及独立工作树，普通和引用会话不变

### Requirement: 依能力及用户意愿创建原生容器
系统 SHALL 明示影响并允许仅本地。首次实际创建任务线程时按 Bot、产品、存储身份和必要仓库范围复用容器。
#### Scenario: Codex 持久线程
- **WHEN** 用户选择原生收纳，App Server 支持项目写入
- **THEN** 原生项目不绑定额外目录，子任务归入同一项目，重启后可按原 ID 续聊
#### Scenario: 存量会话整理
- **WHEN** 用户预览并确认整理未分配项目的既有 Codex 子任务
- **THEN** 复检原线程及已有归属，原地调整并核对结果，不修改普通会话或覆盖手动移动
#### Scenario: OpenCode 独立任务
- **WHEN** 验证支持父会话的 OpenCode 创建子项
- **THEN** 在原仓库复用组织父节点，核对成员和目录，原通道恢复执行，父节点不启动模型

### Requirement: 保留原生身份及组织边界
系统 SHALL 禁止按名称认领、伪造工作目录、改写原生数据库或复制会话替代移动。
#### Scenario: 混合通道
- **WHEN** 一个 Bot 同时使用不同 Agent
- **THEN** 明确各来源收纳结果，DSH 与未确认的 Antigravity 仅本地，ZCode 桌面继续专库，归组不触发重发或重复导入
#### Scenario: 回收
- **WHEN** 用户删除 Bot 或回收工作树
- **THEN** 不连带删除原生项目、父节点和原生历史
