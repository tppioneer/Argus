# AG-29 至 AG-34 · 五款 Agent 会话权限 · Windows 0.6.0.161

[设计与验收](../openspec/changes/unify-agent-session-access/design.md) · [Codex 权限与授权详情](140-session-permissions.md)

普通对话输入框底部点权限菜单。新对话选择后再发送。已有会话请在空闲且队列为空时选择。切换本身不产生模型请求。仅在信任项目时放宽权限。原生会话可能将选择同步到原客户端。

| 通道 | 可选策略 | 生效和恢复 |
| --- | --- | --- |
| Codex | 默认、完全权限 | 已连接线程即时核实沙箱及审批，默认读取项目策略 |
| ZCode | 沿用原端、修改前询问、自主执行、规划、完全权限 | 下次发送前 setMode 并核对订阅快照。恢复具体模式请选回该项。沿用原端仅取消待发送选择 |
| Antigravity | 按 ACP 实际返回提供默认、自动编辑、自动审批、规划 | 每轮恢复后核对。自动审批仍可能询问不可逆操作 |
| OpenCode ACP | 默认、Argus 自动审批 | 对读、搜索、编辑和命令的单次授权逐项留痕，保留其余提示。关闭后清除。Run 通道在声明 --auto 时提供原生启动预设 |
| DSH | 本机默认、工作区可写、完全权限预设 | 检查官方 ACP 配置后向独立进程提供预设。默认不覆盖环境。仅展示预设，原端没有提供生效状态查询 |

## 契约与生命周期

Installation.AccessModes 为服务端允许的原生选择，Codex 兼容原 Features.SessionAccess。新会话 Command.Access 例如 `"yolo"`，已有线程 SetSessionAccess(id, seq, mode)。View.AccessChoice 为本次连接的选择。Session.Access 可选 Source 区分 acp、preset、run、argus，例如 `{"Native":"auto","Source":"argus","Sandbox":"","Approval":""}`。后者只用于展示与历史。关闭、重启后不从历史自动提权。任务与 Bot 授权独立。

## Windows 现场复核

用临时项目建立各 Agent 普通会话，记录原生权限。选择对应策略并确认，发送「请读取 README 的标题，仅回复标题」。核对权限来源、授权详情及原线程标识。选回原策略再续聊。对照另一会话，核对配置文件保持不变。Antigravity 需登录，具体模式取决于设备与账号。

## 验证记录

- 本地 Linux 临时配置和回环模型。Codex 0.179.0 App Server 完成新建、原线程切换、恢复项目默认。ZCode 4.2.0 完成 yolo 新建、恢复原 ID、切回 guarded、模型切换与续聊。单独实验发现不发送便退出后 setMode 回执可能失效，因此在真正发送的进程核对。
- OpenCode 1.19.6 的 Run 续聊使用原生 --auto。ACP 会话执行一次临时项目 sum.js 读取，核对单次审批、已投递记录及切回默认。没有修改用户规则或使用持久许可。
- DeepSeek Harness 0.3.0-rc.4 的官方 ACP 配置匹配，独立进程分别使用完全权限和工作区可写预设，同 ID 续聊成功。验证范围是预设和消息链路，未借助高风险命令验证沙箱。
- Antigravity 1.6.4 真实 CLI 通过 ACP 握手。模式发现、切换和回执使用模拟 ACP 端验证。登录后实测仍需 Google 账号。
- 前端 32 项主流程、13 个事件回放、Go 主流程、静态检查及 Windows x64 构建。Windows 原生流程与分发结果见本次提交的 GitHub Actions。个人账号、企业策略和本机 ZCode 桌面版仍需实机核对。

以下为 Chromium 运行实际权限组件并注入模拟会话的截图。

[Codex](evidence/ag-34/codex.png) · [ZCode](evidence/ag-34/zcode.png) · [Antigravity](evidence/ag-34/agy.png) · [OpenCode ACP](evidence/ag-34/opencode-acp.png) · [自动审批确认](evidence/ag-34/opencode-acp-confirm.png) · [OpenCode Run](evidence/ag-34/opencode.png) · [DSH](evidence/ag-34/dsh.png) · [预设确认](evidence/ag-34/dsh-confirm.png)
