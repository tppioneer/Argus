# 普通对话输入 V1 · INPUT-01 至 INPUT-08 · 0.6.0.203

[OpenSpec 设计](../openspec/changes/unify-conversation-input/design.md) · [需求与场景](../openspec/changes/unify-conversation-input/specs/conversation-input/spec.md) · [开发计划](02-roadmap.md)

## 怎么用

1. 在项目里新建普通会话，或回到已有会话。行首输入 `/`，查看当前可用操作。选 `/model` 打开原模型选择器，选 `/files` 进入文件搜索。实际项目中只显示当前可操作的入口。
2. 输入 `$` 搜索技能。选中后继续写问题。输入 `@order`，选择目标文件。选目录可继续向下找。同名文件看右侧目录，选中后悬停可核对路径。
3. 用上下键和 Enter 选择，Esc 收起。关闭候选后 Enter 发送，Shift + Enter 换行。点击标签可移除。切换执行者保留同项目的正文和文件，原端指令及技能需重选。
4. 有任务执行时可将带引用的消息排队。立即引导不支持等价提交引用。切换会话在本窗口保留草稿，队列和已发送消息随原会话存储。

## 工单与实现依据

| 工单 | 范围 | 验收依据 |
| --- | --- | --- |
| INPUT-01 | 宿主按已登记项目、会话、安装及真实工作目录提供候选 | 新建不要求已有线程。共用文件索引，原生候选按执行者和会话区分。查询期间不发送消息 |
| INPUT-02 | 文件路径进入实际文本，原生技能独立传递 | Codex 0.179.0 的单独 mention 在模型请求里丢失文件名。本版回环验证首次和恢复后两次请求均含两条相对路径及技能正文，未附带文件测试正文 |
| INPUT-03 | Codex 按本机协议支持 skills/list、review/start、thread/compact/start | 真实 App Server 回环返回审查轮次和压缩完成事件。控制操作不计为额外用户消息 |
| INPUT-04 | OpenCode ACP 接收 available_commands_update，按同名本机技能清单分类 | OpenCode 1.19.6 本地 ACP 回环收到命令清单，模型请求分别含项目命令或技能正文、参数和路径。未收到原端清单时不伪造会话命令 |
| INPUT-05 | ZCode 通过 workspace/readPresentation 读取原生与自定义命令 | 本机测试工作区发现 goal、init、check-ui 和 release-notes。目标和压缩使用专用协议，其余交给 session/send。桌面凭据及在线执行待实机验证 |
| INPUT-06 | DSH 读取允许用户调用的本机技能，首行发送 /技能名 和参数 | DSH ACP 本地回环中同时确认技能正文、参数和路径 |
| INPUT-07 | Antigravity 监听 ACP 回执，保留本地操作 | 协议样例验证按会话接收命令。没有返回命令时显示能力说明。未验证 Google 登录后的真实命令集 |
| INPUT-08 | V1 统一候选、标签、键盘、排队和切换 | Chromium 运行产品 LiveWorkspace，核对明暗主题、输入与选择、双文件及技能派发参数、切换保留和模型选择。Go 主流程覆盖取队列、独立工作树与协议操作 |

## 接口和约束

- Wails 的 `InputCandidates({ProjectID,Session,Agent,Program,Trigger,Query})` 返回 `ToolReference[]`。Session 为空时使用项目登记路径，已有会话按宿主绑定解析。目录只用于继续浏览。候选含 ID、Kind、Name、Path、Agent、Description、Scope 和 Stamp。文件及目录返回相对路径。
- 相同查询范围合并并缓存 12 秒，文件枚举上限 3 万项或约 1.2 秒，每次最多返回 24 项。遵守项目源码过滤，跳过隐藏路径、构建目录及链接。大型仓库可能只覆盖部分文件。候选只代表发现结果，权限由原会话继续控制。
- `Command.References` 随 new、send、enqueue 提交，宿主核对已签发标识、当前绑定、文件及技能。独立工作树按实际检出路径重新绑定，项目技能还要核对内容。队列执行前重新核对，引用变化时保留队列并暂停。普通文件以 JSON 相对路径列表附在消息文本后，显式附件继续走原附件通道。路径送达不代表 Agent 已经打开了文件。
- 最多选 12 项。Codex 可选多项技能，原生操作单独执行。其他端一次选择一条指令或一个技能。原端扩展、模型及授权沿用原配置。Bot、子任务、安装建议和 Mock 均不通过普通输入取得新权限。
- 不写入新数据库表，不绑定 CLI 固定版本，不修改原生配置。沿用原端会话恢复和一致性核验。原生目录及账号状态会影响菜单，截图所示名称来自示例项目。

## 运行证据

下图为实际 React 组件在 Chromium 中的运行截图。宿主桥和会话数据使用演示夹具。Codex 技能、ZCode 目录和文件候选取自本地测试项目与程序，OpenCode 菜单使用 ACP 事件样例。回环测试使用独立配置和本机模型响应服务。截图不代表 Windows 实机或五个在线账号均已验收。

| 场景 | 运行截图 |
| --- | --- |
| 浅色 · 首发快捷操作 | ![Codex 输入](assets/input/02-slash-zoom.png) |
| 文件搜索 | ![文件检索](assets/input/04-path-zoom.png) |
| 技能和两条路径 | ![多项草稿](assets/input/05-draft-zoom.png) |
| 深色 · 恢复后的会话 | ![已有会话](assets/input/06-codex-zoom.png) |
| 切换执行者 | ![保留草稿](assets/input/08-retain-zoom.png) |
| ZCode 项目指令 | ![ZCode](assets/input/09-zcode-zoom.png) |
| OpenCode ACP | ![OpenCode](assets/input/10-open-zoom.png) |
| DSH 本机技能 | ![DSH](assets/input/11-dsh-zoom.png) |
| Antigravity 本地操作 | ![Antigravity](assets/input/12-agy-zoom.png) |
