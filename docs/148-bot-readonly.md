# EXT-14 · Bot 主控只读查询

从主对话输入框旁进入「只读查询」。核对服务、空间、指派人、接收模型与日期，单独点「仅授权列表」或「仅授权详情」。下一次用户发送时绑定许可，默认单回合，最长 15 分钟。勾选连续授权才可在此主对话的后续用户回合继续使用。可在同一入口撤回。自动汇总仍只接收 get_task_result。

例如，先授权列表，再发「列出本周分给我的严重 DTS」。查询后本轮只展示资料，继续排查须另发单号、对象与目标并走授权委派。对话中保留本轮答复和来源标识，后续组装对话时省略该轮主控答复。已经显示或交给获准模型的内容无法收回。

## 企业接入条件

默认无服务也无授权。此版接入一个经企业审核、具备专用只读身份的无状态 HTTPS MCP 网关。普通用户无需创建以下文件。仅在 IT 核验服务实现、只读角色、租户、接收方与数据分类后部署，且须在 Windows 上保护策略目录，只允许管理员写入。没有获准环境时保持未配置。当前限定一个项目、一个绑定身份和一个接收模型。其他项目仍可使用既有编排。

在 Windows Known Folder ProgramFiles 下的 Argus/policy 放置 dts-readonly.json 与 dts-user.dpapi。后者是当前用户以 DPAPI CurrentUser 加密的 UTF-8 只读 bearer token 二进制，无换行、无附加熵。宿主按需解密，不传给模型、CLI、前端或审计。策略由受信部署方提供，禁止从市场、仓库或模型回答自动生成。以下为字段示意，摘要均须替换。

```json
{
  "Server":"dts-reviewed","Endpoint":"https://dts.example.org/mcp",
  "Version":"1","Revision":"r1","ReadOnly":true,"List":true,"Detail":false,
  "ProjectID":"project-id","Directory":"D:\\work\\repo","Tenant":"org",
  "Space":"A","Subject":"user-id","Provider":"openai","Model":"approved-model",
  "CodexVersion":"approved-version","Profile":"profile-hash",
  "ConfigSHA256":"native-file-hash","CertSHA256":"tls-leaf-hash",
  "ToolsSHA256":"reviewed-tools-hash"
}
```

所有摘要使用小写 SHA-256 十六进制。依次核验用户级 Codex config.toml 原始字节、HTTPS 叶证书 DER 及 Go encoding/json 重编码后的 tools 数组（字段排序，保留数组顺序）。要求原生 mcp_servers 下 Server 同名项使用相同 URL。Profile 沿用 account/read 身份，为 Go JSON 字符串数组 [清理后的 CodexHome 路径的摘要, account.type, userId] 的摘要。缺少 userId 不投递业务数据。审批端需独立核对当前发布的实现与工具契约，任何摘要或身份变化均需重新审核。部署端还须独立保障受信 CLI 与服务的完整性。上游权限由企业配置与核实，不能仅凭服务器自述判定。

## 调用契约

- Wails PreviewBotQueryGrant(bot, thread) 返回范围、选项、有效授权和五分钟预览 ID。ConfirmBotQueryGrant(bot, thread, plan, timed) 逐工具消耗一次预览。RevokeBotQueryGrant(bot, thread, grantID) 按不可复用的许可标识撤销。许可仅驻内存，关闭、重启不会续签。未提供跨会话许可。
- 唯一主控服务为 argus。宿主单独对已核准端点使用 MCP 2025-06-18，依次 initialize、notifications/initialized、tools/list、tools/call。仅接受 JSON、无会话标识、不重定向，不处理远端指令或自动重试。证书链、主机名、固定叶证书、服务名、版本和工具清单均须匹配。
- query_dts_list 支持可选 severity=critical 和本轮游标。query_dts_detail 只接受 4–24 位数字字符串 id。宿主补入 tenant、space、assignee、revision、from、until，列表另带 limit。时间为 UTC+8 周一零点起七天，左闭右开。每轮 6 次、累计 60 条，每页最多 20 条，每次上游交互总计 8 秒。原始分页键仅宿主持有。
- tools/call 的 structuredContent 须含 tenant、space、subject、revision、readOnly=true、rows 和可选 nextCursor。每行包含 tenant、space、assignee、assignedAt（RFC3339）、id、title、severity、state，详情另有 summary。核验归属后重建允许字段，标题 96 字、摘要 240 字，来源和条数由宿主生成。数据只作不可信资料。业务更新、源码检索、Git 均不在此协议中。
- bot_query_audit 仅存许可摘要、范围修订摘要、工具、结果码、条数、耗时和时间。分析与任务仍走原执行账本。普通安装不修改授权。

## 验收进度

| 条目 | 本次依据 | 待实测 |
| --- | --- | --- |
| R6-01 | TestDTSAssignedList 真实本地 TLS 握手、四步 MCP、限定范围和中文列表投影 | Windows、DPAPI 与企业只读账号联调 |
| R6-02 | 汇总分支在加载许可前返回，复用既有唤醒流程 | 持有时限许可时的外部审计 |
| R6-03 | 独立详情许可与按对象回读 | 核准详情字段实测 |
| R6-04 | 固定范围、游标映射、调用与行数额度 | 多页真实数据 |
| R6-05 | 内存撤回、取消上下文、投递前核对 | 企业网关取消记录 |
| R6-06 | 裁剪字段、活动记录与独立审计 | 端到端回执对照 |
| R6-07 | 查询后禁止同轮写工具，下一轮由用户点明目标，复用独立委派 | 用户指定两个真实单号后的执行验证 |
| R6-08 | 无业务写入适配器，保持待处理，不授予主控变更能力 | 企业另行提供获准的写入执行者及独立授权后验证 |
