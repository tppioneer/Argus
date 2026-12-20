# Argus Windows · 仓库安全护栏

安全护栏是可选的企业功能。**标准构建默认关闭**。开启后，同一个企业 Agent 可提供内部和外部模型。每次分配先根据内容来源筛选实际可用的路由，再按用户选择和当前负载分配模型。

V0.0 是可运行的设计工程。仓库身份、路由归属、企业策略和模型占用都使用固定样例。护栏示例不扫描磁盘，不读取真实白名单，也不会向模型发送请求。

## 在哪里看

打开 [第 11 章](../design/SCREENS.md#m11)，或在 [设计索引](../design/index.html#S01) 搜索“安全护栏”。本地开发时可从 `/guide.html` 点击“进入演练”。S01–S05 为独立的开启态样例，进入、退出或刷新它们都不会改变其他页面的部署配置。

| 场景 | 设计稿 | 演练路径 |
| --- | --- | --- |
| S01 | [Nova API 只允许内部模型](../design/screenshots/S01-guardrails.png) | `/argus-guardrails.html#sensitive` |
| S02 | [Orbit Web 可用外部模型](../design/screenshots/S02-guardrails.png) | `/argus-guardrails.html#allowed` |
| S03 | [查看组织管理的只读白名单](../design/screenshots/S03-guardrails.png) | `/argus-guardrails.html#policy` |
| S04 | [对敏感附件停止发送并保留草稿](../design/screenshots/S04-guardrails.png) | `/argus-guardrails.html#blocked` |
| S05 | [Bot 分发、排队与恢复](../design/screenshots/S05-guardrails.png) | `/argus-guardrails.html#bot` |

**[P08 设置中的安全护栏](../design/index.html#P08)**　从 S01 点左下角「设置 → 安全护栏」。在「本机项目」与「已在白名单」之间切换，按项目名或仓库标识搜索。此处只读，不能修改规则或开关。标准配置下，该分类及其搜索结果默认隐藏。S03 用于在新建会话时核对规则，P08 用于从设置集中查询。

在独立演练中另可将地址最后的片段改为 `#plain`、`#unknown`、`#stale`、`#busy`，依次查看普通目录、Git 身份待核验、策略过期和内部模型满载。S03 还原四个已接入的仓库。在实际新建会话的“安全护栏”里还可以核对普通目录 Scratch。

## 如何开启

修改 [frontend/public/argus.config.json](../frontend/public/argus.config.json) 中唯一的开关。仓库提交值如下。

```json
{
  "guardrails": {
    "enabled": false
  }
}
```

- 将 `false` 改为布尔值 `true` 后重新加载开发页面。标准构建缺少此项时保持关闭。页面不提供可绕过企业策略的设置按钮。
- 前端构建把文件原样复制到 `frontend/dist`。Windows 应用嵌入构建时的资源，改完配置需重新运行 [桌面构建](WINDOWS.md)。只改已生成的 EXE 旁边的文件不会生效。
- 企业打包时可通过构建环境变量 `VITE_ARGUS_GUARDRAILS_REQUIRED=true` 模拟组织强制开启。此时本地开关不能关闭护栏。该变量只用于部署，不能代替受信的企业策略服务。
- 标准构建在页面初始化前读取本地配置。配置文件缺失时按默认值处理。文件请求异常或 JSON 无法解析时限制外发，避免把读取失败当成授权。读取配置不触发线上白名单查询。
- 回归测试使用默认配置构建。交互测试在隔离页面内模拟不同配置，不改磁盘。不要把本地开启值或企业信息提交为通用默认值。

## 开启后的判定

| 来源 | 可用范围 |
| --- | --- |
| 所有 Git 来源均命中有效白名单 | 内部和已启用的外部模型。用户可以固定内部模型 |
| 存在未列入的仓库、Git 身份无法核验、策略过期 | 仅已核验的内部模型 |
| 已确认的非 Git 普通目录 | 目录本身不参与仓库匹配。带入的 Git 文件、历史与附件仍需分别判定 |
| 没有来源或来源不明的文档 | 仅内部模型。补选白名单项目不解除原有限制 |
| 目标路由归属不明 | 禁止选用此路由 |
| 没有空闲的合规模型 | 不向被限制的模型回退。S05 仅挂起受影响的子任务 |

**会话。** 从 `/argus-modes.html?project=1#select` 进入 Nova API。企业 Agent 下的外部模型禁用，自动轮询、并行对比和团队协作应用同一限制。切换至 Orbit Web 后，选择外部模型并添加 Nova API 的登录分析文档。点击发送和按 Enter 都应被拦截。保留草稿和附件，切换到内部模型后需再次发送。已输入的草稿随项目切换保留来源。项目名、路径和模型名都不能单独授权。

**设置。** 在「Agent 与模型」里勾选或星标模型时，模型的可用范围仍由本次请求的来源决定。「常规 → 默认打开方式」只指定用户点击网页或 Markdown 链接后使用的外部应用，不能据此授权向外部模型发送内容。

**历史。** 打开 `/argus-history.html#thread-19` 查看 Nova API 的旧会话。受限的历史连接不能直接续聊，原记录仍在历史中。单独新建会话时沿用项目，不复制旧审批。历史预览、工作台和会话分配需要分别核对发送和键盘行为。

**Bot。** 从 `/argus-bot.html` 打开小汐，点“按标题分析”再发送。主控使用内部模型分发与汇总。相互隔离的子任务按各自输入判断。外来 Markdown 的文件名、标题和用户补选的项目都不能证明来源。用“本地文档”示例核对 S-1046。原外部路由受限时，保留报告和原连接记录。由用户明确选择新的内部会话，重新分析、重新确认，其他方案继续处理。

## 开发交接

| 位置（相对 frontend/src） | 职责 |
| --- | --- |
| `features/guardrails/config.ts` | 读取部署配置。加载依赖配置的模块前完成判断 |
| `features/guardrails/catalog.ts`、`policy.ts` | 示例身份与模型部署目录、合并来源、策略判定和负载选择 |
| `features/modes/DirectSetup.tsx`、`sessionPool.ts` | 新建会话、选择器和实际模拟分配前的复核 |
| `features/bot/guardedRoutes.ts`、`relayLogic.ts` | 主控、子任务、原报告续改和独立内部会话 |
| `features/settings/preferences.ts`、`panes.tsx` | `managedPreview()` 控制设置入口可见性，`Policy` 只读展示项目范围与白名单 |
| `features/guardrails/preview.tsx`、`Batch.tsx` | 设计索引的可复现示例，不写用户配置 |

**生产接入边界。** 代码平台应提供可信实例与稳定仓库 ID，分支及 worktree 继承原仓库身份。检查子模块、嵌套仓库与多来源上下文，不能仅凭目录中缺少 `.git` 判断。实际请求出口要核查最终路由、来源集合和策略版本，包括续聊、工具回填、自动摘要、重试、降级与所有子 Agent 调用。无法约束实际出站路径时，敏感仓应停用该连接。客户端提示和演示目录不构成安全边界。

在 `frontend` 目录按 [README](../README.md) 运行 `npm run verify`。只检查护栏和相关设置时，先构建，再执行 `npm run visual -- --id S01,S02,S03,S04,S05,P08`。
