# FIX-79 · 五款 Agent 调研与设计

## 原生能力核对

| Agent | 依据与结论 | Argus 路径 |
|---|---|---|
| Codex | 官方 0.172.0、0.179.0 的 app-server generate-ts 导出 ThreadSetNameParams(threadId,name)，返回空对象。[协议](https://github.com/openai/codex/blob/main/codex-rs/app-server/README.md) | 同一 App Server 校验 CODEX_HOME、账号、线程及目录，thread/read → thread/name/set → thread/read 核对 name。不能把请求成功当成改名成功。 |
| OpenCode | [v2 路由](https://github.com/anomalyco/opencode/blob/d50b96e1ecdc7f1515893d11d2dd7dab43b6c56f/packages/protocol/src/groups/session.ts)。1.19.6 和 2.6.7 临时库分别实测 GET、PATCH、GET 中文标题成功，v2 可返回空更新响应。 | 仅本机原安装，临时启动经随机口令保护的回环服务，读取子进程报告的端口。v1 用 /session/{id}，v2 用 /api/session/{id}。只传 title，重新 GET 核对 ID、目录和标题。 |
| ZCode | [桌面调度](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/packages/services/src/zcode-agent/zcodeTaskIndexSyncer.ts) 使用 V4 renameSession。4.2.0 实测冷启动改名及重开 session/list 读回中文标题，无新增推理请求。 | 原 CLI 或桌面内置服务以 v4/command 提交，按 commandId 核对受理，以 session/list 回读为准。桌面额外复用占用检查。原端桌面列表缓存可能需刷新。 |
| DSH | [0.4.0-rc.1 ACP 契约](https://github.com/deepseek-ai/deepseek-harness/blob/a27af8b2726eccfcbdbffc1c79b5100248bb81bc/packages/acp/acp/README.md) 支持列表与恢复。内部 Session Controller 有 session/rename，当前 ACP 入口未暴露。 | 仅本地，不把内部方法名发送到 ACP。 |
| Antigravity | 1.6.4 的 conversations --help 只有 list、clean、compact。[ACP 文档](https://antigravity.google/docs/ide/extensions/acp) 未确认改名能力。 | 仅本地，不借用对话、指令文本或私有数据库。 |

## 保存与隔离

- 默认仅保存到 Argus。选择同步只对本次有效。预览来自宿主，提交时重新核对绑定指纹。渲染层只传 Argus 记录 ID、记录类型、标题和用户确认的指纹，不能选择程序、原 ID、URL 或目录。
- 已加载的会话写本地 Title，未打开的索引写 Alias。先确认本地提交，再释放全局锁执行原生 IO。同一来源线程串行，重同步保留别名。仅成功回读后将对应索引的原生 Title 更新并解除本次别名。原端失败仍保留本地名称，结果未知不重发。
- 线程、来源、项目实际目录、账号或可用性不足时仅本地。正在执行、排队、待答和隔离工作区不做原端写入。不按标题检索，不恢复对话、不新建线程、不发消息、不直接改原端数据库。OpenCode 新建会话记录数据目录指纹，旧记录无法核对时保留本地范围。

## 宿主契约与兼容

- PreviewRename(id, indexed) 返回 Agent、Reason、Token。Token 为空时只提供本地保存，Reason 是可展示的说明。弹窗每次打开默认不勾选，切换会话后弃用旧范围。
- 仅本地路径保持原 OrganizeSession / OrganizeIndex，不请求模型或读取原端正文。同步时调用 RenameSession(id, indexed, title, token)。本地提交失败或选中目标发生变化时返回错误，不向原端写入。成功返回结构表示本地保存已完成，Confirmed 仅表示同一原生线程的目标标题已回读，Message 给出原端结果。只允许单行 1–100 个字符。
- 更新前复核登记的原安装。OpenCode、ZCode 跳过可能创建探测会话的模型发现。Codex 额外核对实际安装导出的 ThreadSetNameParams。原端操作有独立的 25 秒上下文，不阻塞其他会话的流式接收。
- 沿用 SQLite 现有 JSON 记录。新建 OpenCode 线程的 RenameSpace 存数据目录摘要，不改变续聊与绑定含义。同步成功在索引记录 TitleConfirmedAt，早于本次确认的扫描不得用旧标题覆盖它。该时间不参与排序，不把改名当成新消息。

### OpenCode Run 目录一致性

[1.19.6 的 Run 实现](https://github.com/anomalyco/opencode/blob/v1.19.6/packages/opencode/src/cli/cmd/run.ts#L334) 优先读取 PWD。[Serve](https://github.com/anomalyco/opencode/blob/v1.19.6/packages/opencode/src/cli/cmd/serve.ts) 按请求头解析工作区。启动 Run 时将子进程 PWD 对齐实际工作目录，v1 服务请求显式携带编码后的 x-opencode-directory。启动期仅对临时连接及读取错误做有限次 GET，最多提交一次 PATCH。未拿到有效原端记录时显示连接、HTTP、格式、身份或目录核验结果，绝不按会话名回退匹配。
