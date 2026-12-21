# Argus 软件设计 · V0.1.0-mock

**设计目标**　用户带着一个本地项目的问题进入 Argus，先拿到可追溯的分析，再决定是否在同一个 Codex 线程继续。任意时刻都应能回答三个问题。当前是哪一个项目和线程、它在等谁、哪一次确认允许了什么操作。

范围对照 [R01–R12](01-requirements.md) 和[版本计划](02-roadmap.md)。运行边界以 [ArgusPort v1](05-contract.md) 为准。当前交付包含详细设计、可执行的协议样例和本地 SQLite 服务，桌面界面按 I1、I2 实现。

## 1. 进程及依赖方向

```mermaid
flowchart TB
  UI["Windows 窗口 · React 视图"] --> Local["路由、草稿、选区、滚动位置"]
  UI --> Actions["应用用例 · 发送 / 回复 / 审批 / 停止"]
  UI --> Read["会话读模型 · createSync"]
  Actions --> Port["ArgusPort v1"]
  Read --> Port
  Port --> Mock["模拟 Codex 与命令"]
  Mock --> LocalData["工作区与偏好适配器"]
  LocalData --> Storage["Go + SQLite 本地服务"]
  Port -.将来.-> Bridge["Wails v3 绑定 · 事件订阅"]
  Bridge -.-> Core["Go 用例服务 · 命令去重 / 状态机 / 事件日志"]
  Core -.-> Adapter["Codex app-server 适配器"]
  Core -.-> Storage
  Core -.-> Win["Windows 项目选择与剪贴板"]
```

本期交付 TypeScript 契约、客户端同步器、Mock 和 Go 本地存储服务。UI 开发保持 React + TypeScript，Windows 宿主沿用 Go + Wails v3 + WebView2。首个窗口已注入业务端口和本地数据接口，组件只依赖接口和读模型。不开放本地 HTTP 端口，不引入远端服务。Mock 返回的路径、差异、工具消息、测试结果都是示例，不读写仓库、系统剪贴板或原生 Agent 配置。

| 层 | 职责与不变量 | 已有或规划位置 |
| --- | --- | --- |
| 视图 | 展示、焦点、快捷输入、选项草稿。以当前会话 ID 派生待处理，不用标题匹配 | [前端设计](04-frontend.md)，I1 起建 |
| 应用层 | 建会话后发送、区分同一次重发和新一轮分析。响应超时时先核对服务状态 | I1 的用例控制器 |
| 同步层 | 先订阅再读快照，消费增量、合并刷新。断开保留最后视图，不自动提交 | [sync.ts](../frontend/src/client/sync.ts) |
| 端口 | 三个方法，纯 JSON 数据。请求、命令、轮次各有独立标识 | [argus.ts](../frontend/src/contracts/argus.ts) |
| 模拟服务 | 维护唯一会话事实、问题、报告版本、执行阶段、幂等记录。推进器只供测试或演示驱动 | [mock](../frontend/src/mock) |
| 本地数据 | 界面偏好、项目索引、会话、报告和回执持久化 | [SQLite 服务](07-storage.md)，[T02 窗口绑定](../internal/storage/bindings.go) |
| 将来宿主 | 进程启停、目录身份和实际权限校验、文件输出、原生线程恢复。前端无法直接拼接终端指令 | 真实接入阶段另建 Go 适配器 |

## 2. 数据模型与身份

| 实体 | 键与关系 | 生命周期 |
| --- | --- | --- |
| Project | `id` 标识工作目录，`baseRevision` 是分析所依据的工作区版本 | 再开同一目录移至最近顶部。同名目录不合并。真实版须识别目录别名和不同 worktree |
| Session | `id` 属于 `projectId`，绑定 `agentId + threadId`；`modelId` 是实际选择的固定模型 | 单会话同一时刻只允许一个活动轮次。切后台不取消，不复制线程 |
| Turn | `sessionId + turnId` | 发送产生分析轮，批准后在相同线程启动独立修改轮。停止针对具体轮次 |
| Pending | `sessionId + turnId + requestId + revision` | 一个等待中的会话只有一项有效请求。处理、停止或替换后旧请求失效。待处理为派生列表 |
| Report | `id + version` 绑定项目、会话、原生线程、来源轮次与基线 | 内容和路径按版本保留。文件名、标题、外部路径和复制动作均不构成授权 |
| Change / Verification | 隶属会话本次修复 | 只展示本次模拟变更。结果区分未运行、通过、失败；拒绝执行测试不会抹掉已有变更 |
| Receipt / Event | `commandId` 标识一次意图，`seq` 表示工作区内已提交的状态顺序 | 回执不代表任务完成。新客户端恢复时先取快照，不回放历史写命令 |

`threadId` 对 UI 为不透明值，由宿主维护。未来原生线程的唯一性还需包含本机 Agent 配置身份。若原生线程不能续接，保留只读记录并提示重新分析，不能静默创建新线程再沿用旧批准。

## 3. 会话状态机

```mermaid
stateDiagram-v2
  [*] --> idle: 创建
  idle --> running: send
  running --> waiting: 单选题 / 方案 / 命令
  waiting --> running: 答题 或 批准修改
  waiting --> idle: 拒绝方案
  waiting --> completed: 允许验证 或 拒绝验证
  running --> stopped: 停止
  waiting --> stopped: 停止并作废请求
  running --> failed: 分析或执行失败
  waiting --> failed: 基线变化或执行失败
  stopped --> running: 新一轮分析
  failed --> running: 新一轮分析
  completed --> running: 后续提问
```

`phase` 独立于 `status`。分析阶段允许问答和生成报告。仅批准当前报告才进入修改阶段。修改轮等待验证命令时可查看已产生的变更。命令被拒绝时流程可结束，`completed` 只表示本轮结束，验证状态由 `verification.status` 单独显示。预期的测试失败为 `completed + failed`，执行器自身出错才是会话 `failed`。

断线是客户端状态，不能把所有会话改成失败或已停止。活动区、待处理与历史三处引用同一条记录。窗口内的滚动位置、输入框草稿、未确认选择和焦点不写回服务状态。

## 4. 关键时序

```mermaid
sequenceDiagram
  participant U as 用户
  participant F as 工作台
  participant P as ArgusPort
  participant A as 模拟执行器
  U->>F: 选择项目和固定模型，发送问题
  F->>P: createSession → send
  P-->>F: 回执及状态变更
  A-->>F: text.delta 与单选请求
  U->>F: 选择并明确确认
  F->>P: answer · 仅当前请求
  A-->>F: 保存报告 v1，等待审批
  U->>F: 核对路径、方案与范围
  F->>P: decideProposal · 版本和基线
  alt 拒绝
    P-->>F: 保留报告，回到空闲
  else 批准且仍有效
    P-->>F: 同线程新修改轮
    A-->>F: 变更与独立的验证请求
    U->>F: 仅本次允许或拒绝
    F->>P: decideCommand
    P-->>F: 变更与验证状态
  end
```

事件始终通过端口送达。一个项目的挂起问题不阻塞其他项目。模拟执行器按会话手动推进，允许先挂起 A 再推进 B，用于验证焦点和待处理隔离。首版无多任务编排、工作树并发写或自动派发。相同项目进入修改时还需核对基线，其他会话针对旧版本的批准不得生效。

## 5. 幂等、恢复与真实接入设计

1. UI 为一次明确动作保留一个 `commandId`。原样重发取得原回执，换参数复用同一 ID 被拒绝。服务在修改状态前复核有效轮次、请求和报告，处理后旧请求立即失效。幂等与请求有效性两层都要检查。
2. 服务变更先提交状态与游标，再通知订阅者。客户端先订阅再读取快照，只合并本会话、本轮、本消息的连续增量。遇到序号缺口或身份不匹配时重读。快速切换项目只切换显示目标。
3. 本地偏好和模拟工作区已通过 Go 服务保存到 SQLite。恢复时先读设置，再加载工作区并按项目核对上次会话 ID。后续真实报告导出再采用临时文件写入与原子替换。文件名和路径不能作为授权依据。
4. 将来接入 Codex 时先核实本机 CLI 版本、初始化能力、线程创建与续接、问题请求、命令请求、取消和断线后的可恢复性。原生请求 ID 仅在所属连接代次内有效。恢复时先查询真实线程并对账，失效问题标为待重新发起。遇到已下发但无结果的写操作不自动重试。
5. Go 宿主应在同一临界区核对修改租约、工作目录、基线和方案版本，持久化已消费标识，再发送一次执行指令。两个会话竞争同一工作区时只允许一个进入修改。真实只读约束、授权范围或原线程恢复无法验证时，保持只读并说明原因。

## 6. 开发与验收边界

- 事件日志只记录关联标识、耗时、状态迁移和错误码。默认不记录提示词、文件正文、目录全名或凭据。
- 生产适配器用与 Mock 相同的契约样例验收。实机上还要验证 Windows 中文路径、IME、DPI、断进程恢复以及仓库实际变化。Mock 的绿色结果不能签发真实写入能力。
- 企业护栏沿用冻结设计。本期只使用从初始即关闭的标准配置，不设计运行时开关，不执行相关场景或边界测试。

## Q35 · 启动顺序

[本地存储启动提示](58-startup-recovery.md)在 Wails 注册服务前由 Windows 宿主处理。存储成功后才继续装配。重试不触发工作区命令。
