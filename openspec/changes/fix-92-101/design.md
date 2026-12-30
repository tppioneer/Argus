## 设计

- **#92 同步会话打开无闪烁与无全量置灰**：Go `View` 透出 `IndexID`；前端 `projectEntries` 按 `IndexID` 与 `Session` 双键去重并在 `open` 时并行读取 `Snapshot` 与 `SubscriptionState` 后同帧提交；侧栏与项目页仅禁用并高亮正在读取的那一行，使用稳定 React key。
- **#93 深色「立即引导」对比度**：为浅色/深色主题显式定义 `--argus-action-fill` / `--argus-action-hover`，输入框 `.add-next + .guide` 改用主操作填充色与白色文字。
- **#94 Codex 单项目合并显示**：`SubscriptionSource` 暴露 `Origin`；仅在同一目录下不同 Codex 项目 ID（不含空 ID）数量大于 1 时展开原生分组，此时空 ID 分组显示「未关联 Codex 项目的会话」并附归属说明；单项目或无项目 ID 时合并为一个 Codex 勾选框，不改写原归属。
- **#95 首次启动不自动添加默认项目**：移除 `Service.load()` 中的自动 `register(s.directory)`；新增幂等 `UseDefaultProject()` 仅在用户点击「使用默认目录」时注册或恢复；`codex.db` 升级至 v20 时，若内部默认目录无任何自定义显示、会话、索引、订阅、Bot、任务或执行记录，则清理该空项目行，不按名称过滤用户同名仓。
- **#96 / #99 / #101 默认权限与完全访问（YOLO）**：`ProductModels.DefaultAccess` 持久化各 Agent 新建普通会话默认权限；`Command.Access="native"` 区分单次覆盖回原生默认与未指定沿用偏好；`Setup` 提供默认关闭的一键开启开关与统一风险确认弹窗（排除仅自动审批或不支持的 Agent 并说明原因）；`AgentHistory` / `ProductDetail` 复用 `Dropdown` 按 Agent 配置；Antigravity 检测 `agy acp --help` 的 `--dangerously-skip-permissions` 仅对目标普通会话进程传入，关闭或覆盖时使用不带参数的新进程，区分「沿用原生设置」与 `default` 并将 `auto` 标为「自动」；ZCode 在隔离延迟探测会话上通过 `session/setMode` 与 `session/subscribe` 快照核验权限切换（覆盖 4.2.1 与 4.2.4 及后续补丁版本），区分「沿用原端」与「变更前确认」。
- **#98 推理强度定宽与提示精简**：`.effort-picker .dropdown-name` 固定 `2em` 居中，自动轮询下移除「· 不支持时沿用默认」。
