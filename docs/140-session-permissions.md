# AG-28 · 对话权限与授权历史 · Windows 0.6.0.160

[OpenSpec](../openspec/changes/session-permission-controls/design.md) · [原生授权通道](138-native-permissions.md)

## 如何使用

1. 在普通 Codex 对话输入框下方点「本地环境」旁的权限按钮。新建会话默认沿用 Codex 的项目策略。选择「完全权限」后需单独确认，发送前仍显示「待发送」。此选择仅用于本次创建。更换项目或 Agent 后需重新选择。
2. 打开已有会话，连接成功后展开菜单查看实际沙箱与审批设置。离线时先点「恢复连接」。仅空闲且无排队或待确认事项的普通线程支持切换。切换不会追加聊天消息。
3. 若出现「执行命令 · 允许一次」，在对话或「待处理」的已处理记录点「授权详情」。可以查看当时记录的 Agent、工作目录、命令、申请原因、范围与回答。旧记录按已有信息展示，无法追溯缺失的原端字段。
4. 返回「默认权限」会恢复该目录当前的 Codex 原生策略。若原生默认本身是完全权限，实际状态仍显示完全权限。

完全权限允许 Codex 访问工作区外文件、联网和执行命令，建议仅在可信项目中启用。原生线程续聊可能沿用选择。MCP 工具、系统权限、组织策略及 Argus 自己的交付确认仍独立生效。不会改写全局配置或自动回答授权请求。

## 范围和契约

| 入口 | 行为 |
| --- | --- |
| 普通 Codex 对话 | 按本机协议检测功能。仅 dangerFullAccess 和 never 同时成立时显示完全权限。沙箱不限但仍按需审批时单独显示这两个实际值 |
| OpenCode、DeepSeek Harness、Antigravity | ACP 返回可识别的权限选项时显示原生值，否则显示默认权限。OpenCode Run 沿用本机配置 |
| ZCode | 从原生会话快照读取权限模式 |
| Bot | 主控隔离、强制委派、子任务原生权限及交付授权不变 |

后四款当前没有已验证的等价双向切换能力，入口只回显，不代选原生审批。「设置 → Agent 与模型」的能力列表区分「会话权限切换」和「原生授权交互」。

- 新建时 Command.Access 可选 full。普通创建省略策略，显式提权使用 thread/start 的 sandbox 与 approvalPolicy。首轮消息等待返回值核对。thread/resume 使用原线程状态，不从数据库重放提权请求。
- 对已连接的普通线程调用 SetSessionAccess(id, seq, mode)。mode 为 full 或 default。按当前会话版本及进程验证，用 thread/settings/update 设置策略，等同线程 thread/settings/updated 的实际结果。没有有效回执时断开连接并要求重新核对。
- 恢复默认时临时创建同目录的 ephemeral 线程读取有效策略并退订，不发消息、不写入聊天历史。优先保留原生命名权限配置，其他情况使用返回的沙箱策略。仅查询 config/read 时可能拿到空值。
- SQLite 沿用已有会话和决策 JSON。Session.Access 表示最近一次观察，Decision.Access 保留申请当时的策略。示例为 `{"Sandbox":"workspaceWrite","Approval":"on-request","Native":""}`。请求详情沿用 Question.Header，授权范围沿用所选选项的说明。原生响应对象仍只在当前进程持有。

## 验证记录

Windows WebView2 在恢复前核对「权限待核对」和「恢复连接」，恢复后打开「会话权限」并核对两项选择，截图保存在 CI 的 Codex 会话附件中。定位按功能名称，不依赖按钮相邻顺序。

- Codex 0.172.0 和 0.179.0 使用官方 App Server 和本地回环模型，核对新建完全权限、恢复项目默认、再次启用、从另一份 Argus 数据目录导入同一线程并读回完全权限、恢复默认。对照并行会话、线程 ID、模型请求数和配置文件。未使用个人账户或线上付费模型。
- 前端主流程和契约回放、Go 主流程与静态检查、Windows x64 编译。实际设备的系统提权或企业策略需在对应环境确认。
- 下列截图为 Chromium 运行真实组件、注入模拟会话数据的结果。展示不同时间的权限，历史授权来自按需审批时，当前线程已切换到完全权限。

[浅色菜单](evidence/ag-28/picker.png) · [启用确认](evidence/ag-28/confirm.png) · [授权详情](evidence/ag-28/receipt.png) · [深色菜单](evidence/ag-28/dark.png)
