# 五款 Agent 的会话控制

## AG-35 · 统一契约

沿用 Installation.Reasoning 的模型 ID 至有序原生值数组，Features.Effort 表示当前安装的设置能力。可选 ContextWindows 保存模型披露的窗口大小。会话最新声明优先，按安装、会话和模型区分能力。独立进程启动前保存本轮执行身份和偏好，状态更新核对线程及执行身份。

Command 与 Item 使用 EffortModel 和 Effort。例如 `{"EffortModel":"auto","Effort":"high"}`。保留 UI-06 的自动分配顺序和每条排队消息的原始选择。模型分配完毕再匹配，不擅自升降档。默认沿用原生设置，不承诺重置原端历史选择。引导不更改正在执行的轮次。请求支持但未获确认时中止本次发送，避免重复投递。

View.Context 示例 `{"Used":1234,"Capacity":64000}`。只消费与当前轮次对应的上下文，快照替换前值，压缩后允许变小。拒绝用累计消耗或账户额度代替。重连或实际切换模型清除旧占比。缺少可靠分母时显示 --。

## AG-36 至 AG-39 · 适配器

| 工单 | 推理设置 | 上下文 |
| --- | --- | --- |
| AG-36 OpenCode | ACP 按 thought_level 类别或 effort ID 发现，选择模型后用 session/set_config_option 并核对回复。Run 从 models 详情获取 variants，确认支持 --variant 再传参 | ACP 消费 usage_update 的 used 和 size。Run 仅使用有确定窗口的最近 step_finish，按原生上下文口径处理 |
| AG-37 DSH | 保留模型元组映射，读取 reasoning_effort，按连接实际可选值设置 | 复用 ACP 用量事件 |
| AG-38 ZCode | 从快照读取 reasoning.levels，允许同模型仅切档，通过 session/setModel 传 reasoningLevel、版本并核对结果。不写工作区最近使用 | 读取 runtime.contextUsage 和带用量的会话事件。优先本轮声明及当前模型真实容量，旧快照的默认容量不得覆盖 |
| AG-39 Antigravity | 识别 thought_level，按原生值选择，不拆分模型后缀 | 按能力接受 ACP 结构化事件。没有确认信号时展示等待说明，不轮询或自动发送 /usage |

仅在隔离探测会话中补充模型档位，避免遍历用户线程。一些模型仅在选中后公布档位。轮询界面标明确认支持的数量，未知模型不冒充支持，执行前以最新原生声明为准。

## AG-40 · 窗口与验证

沿用 UI-06 的 Dropdown、默认占位与上下文环。区分原生值、当前窗口的偏好和无法获取数据的状态。Mock 只展示演示数据。验证固定、轮询、队列、同模型切换、用量更新与 Windows 对话截图。单独记录真实 CLI 回环、协议样例、原生窗口与尚需账号验证的范围。
