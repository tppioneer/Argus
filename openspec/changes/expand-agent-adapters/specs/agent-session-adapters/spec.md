## ADDED Requirements

### Requirement: 共享 ACP 会话生命周期

Argus SHALL 为 OpenCode、DSH 和 Antigravity CLI 提供共用的 ACP 客户端，分别协商能力与启动配置。消息、工具事件、决定和取消必须关联到来源会话及当前尝试。

#### Scenario: 两个同项目会话同时运行

- **WHEN** 甲产生工具权限请求，乙仍在输出，用户从待处理答复甲
- **THEN** 仅甲对应的请求收到一次答复，输入区上方与待处理同步回执，乙继续输出并保留焦点和草稿

#### Scenario: 停止当前轮次

- **WHEN** 用户停止一个支持取消的会话
- **THEN** 只取消该轮并记录原生结果，确认前保留正在停止或待核实状态，其他会话不受影响

### Requirement: OpenCode 新旧通道共存

Argus SHALL 保留原有 OpenCode 仅文本线程及其受限配置，新建 ACP 会话须核对模型、工作目录、插件、MCP 与工具权限。

#### Scenario: 升级后继续旧会话并新建会话

- **WHEN** 用户继续原有 run 会话，再新建一个可查阅项目的 ACP 会话
- **THEN** 原会话按原程序、模型与会话 ID 续接，不加载项目工具；新会话按自身核准范围访问项目，二者不共享额外授权

### Requirement: DSH 持久会话

Argus SHALL 使用 DSH 的 acp profile，把一项任务绑定到一个主工作目录，按顺序保存语义消息和工具状态。续接与回放须独立判断。

#### Scenario: 重新打开 DSH 子任务

- **WHEN** 用户在客户端重启后继续一个支持 resume 但不支持 load 的 DSH 会话
- **THEN** 先显示本地历史，核对原生会话与目录后续接，新增结果追加到原任务，不重发旧消息

### Requirement: Antigravity CLI 的会话与交互

Argus SHALL 通过官方 agy ACP 服务处理可用模型、CLI 会话、用户提问、工具许可及中断。仅允许明确选择的同轮引导改变当前轮。

#### Scenario: 运行中补充要求

- **WHEN** 用户在活动会话按 Enter 发送普通消息
- **THEN** 消息进入本地队列，只有用户明确选择引导且当前协议支持时才投递到活动轮
- **AND** 对 CLI 可恢复的会话提供续接，不把桌面版或 IDE 历史列为可恢复的 CLI 会话

### Requirement: ZCode 独立协议

Argus SHALL 通过确认兼容的独立 ZCode CLI 处理 ZCode Protocol，核对订阅、事件顺序、快照、停止和交互答复。不得隐式使用桌面内嵌脚本或跳过审批的非交互模式。

#### Scenario: 订阅与恢复结构化会话

- **WHEN** 用户恢复已有线程并对一个待确认操作作出选择
- **THEN** 使用快照和后续事件恢复消息，按交互 ID 答复原请求，重复事件不新增消息或重复执行
- **AND** 工具许可、业务问题和执行结果分别记录，缺少结构化交互能力时不开放相应动作
