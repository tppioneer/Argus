# 技术方案

## 共同约束

服务端按安装、实际协议与会话解析允许值。Command.Access 只接受新会话的显式选择，SetSessionAccess(id, seq, mode) 仅适用于普通、空闲、可写且无待办的原线程。View 暴露可选项与本连接意向，Session.Access 仅存来源和观测，授权记录保留当时值。互斥、原线程、项目、模型和安装核对继续生效。不将 SQLite 观测回放为提权请求。不跨项目、Agent、重启或任务继承授权，不改全局文件。确认展示范围、生效点及风险。协议失败不得带未核对的意向发送或自动重试。

## 执行路径

- AG-29 复用 Codex thread/settings/update 与通知，保持新建和恢复默认语义。其他四款每轮独立进程，区分待生效和确认值。
- AG-30 ZCode 读取 settings.permission.mode，使用 session/setMode 和 expectedRevision，在同一线程复核订阅快照与模型、工作区和空闲状态。提供 build、guarded、yolo 并保留原生 plan。只依赖原生持久化。
- AG-31 Antigravity 从实际 ACP configOptions/modes 筛选 default、accept-edits、auto、plan。优先 set_config_option，兼容 set_mode 后读取状态。按会话选择在新进程恢复时核对。auto 仍可能询问高风险动作，不传跳过所有审批参数。
- AG-32 OpenCode 的 build/plan 为工作模式。2.x Server 规则最后匹配优先，整表替换可能覆盖拒绝项，ACP 使用独立服务。统一使用 ACP 原生的 allow_once，限用户在 Argus 主动开启的当前普通会话、已识别工具和当前请求。保留实际授权记录、未知操作和独立请求人工确认。不写项目规则或永久许可。
- AG-33 DSH 的 ACP 仅公开模型配置。核对官方 ACP 配置中 DSH_PERMISSION_MODE 同时驱动沙箱及审批后，仅向此独立子进程传递预设。区分启动预设和实际回执，默认恢复原环境，不模拟点击允许。
- AG-34 输入框沿用统一 Dropdown，危险选项需确认。离线、运行、排队、只读和 Bot 按来源展示。按五款产品分别记录主流程、真实 CLI 和待实机核实范围。

## 协议联验修订

- ZCode 4.2.0 在仅 setMode 后退出，当前订阅回执与重启后读回值可能不同。已有会话选择显示待发送，在发送连接中切换，成功读回后才提交消息。「沿用原端」撤回尚未执行的选择。
- OpenCode 独立 Run 通道在 run --help 声明 --auto 时使用此原生启动参数，仅作用于当前普通会话的独立进程。明确拒绝仍有效，不能回读具体工具授权。ACP 通道继续单次审批。
