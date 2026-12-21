# Windows 原型与版本归属

本清单是冻结版的历史映射。当前开发先查[新版 124 个变更编号的验收归属](64-viewshot-v2-review.md)，尤其注意 45–51 已更换场景。新交互使用[版本裁定](06-baseline.md#interaction-v2)和[六单场景索引](63-my-bot-architecture.md)，不增加或替换旧图。

下表记录冻结时的原型归属，后续待办以[当前工作范围](02-roadmap.md#当前工作范围)为准。

以 [V0.0.1 原型清单](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/SCREENS.md) 的 14 章、159 个编号为准。点击标题可查看对应 JSON 标注。最早复用指首次采用表内指定区域的计划版本，整页交付范围以该版本需求为准。

首版 **V0.1.0-mock** 参考其中 39 个画面的局部区域。R01–R12 对应[首版需求](01-requirements.md)。Codex 与命令由前端模拟，偏好与会话数据用 SQLite 保存。标为「—」的画面不进入首版，「另排」表示[路线图](02-roadmap.md)尚未确定版本。

首版只恢复本项目自建的会话。R05 的停止、失败重试和 R11 的断线恢复没有独立原图，沿用 C01 的消息区和 07A 的会话行，需按需求补充状态。H01 表示额度不足，69 表示从归档恢复。两者与连接中断分开处理。

S01–S05 和 P08 仅保留静态资料。07A 与 30 的 10 张客户区尺寸对照图不另计编号。

## 01 首次接入（6）

| 编号 | 画面与标注 | 最早复用 | 首版采用区域 | 推迟内容或范围限制 |
| --- | --- | --- | --- | --- |
| 01 | [检测本机 Agent](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/01.json) | V0.1.0-mock | R01 检测进度和结果，仅模拟 Codex | V0.4 扩至第二个 Agent |
| 02 | [选择接入对象](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/02.json) | V0.1.0-mock | R01 单张 Codex 卡片与连接反馈 | V0.4 多卡选择 |
| 02A | [选择历史会话范围](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/02A.json) | V0.4 | — | 导入范围与索引，首版只列自建会话 |
| 03 | [选择可用模型](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/03.json) | V0.1.0-mock | R04 复用已启用模型的名称与选择态 | V0.4 第二个 Agent，V0.5 模型管理与默认项 |
| 04 | [设置中的 Agent 接入](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/04.json) | V0.1.0-mock | R01 仅取 Codex 连接状态及重新检测动作 | V0.5 统一接入管理页 |
| 05 | [管理 ZCode 与默认 Agent](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/05.json) | V0.4 | — | 第二个 Agent 的详情，默认项管理归 V0.5 设置 |

## 02 项目会话（14）

| 编号 | 画面与标注 | 最早复用 | 首版采用区域 | 推迟内容或范围限制 |
| --- | --- | --- | --- | --- |
| 06 | [打开第一个项目](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/06.json) | V0.1.0-mock | R02 空项目引导、选择项目与最近项目 | V0.4 多个 Agent 的接入状态 |
| 07 | [管理多个项目](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/07.json) | V0.1.0-mock | R02 项目名称、路径、最近项目行 | V1.0 完整项目管理与组织 |
| 07A | [同一项目，多个 Agent](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/07A.json) | V0.1.0-mock | R02、R03、R11、R12 客户区、项目侧栏、自建会话与恢复位置 | V0.4 多来源混排与历史分组 |
| 07B | [预览历史会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/07B.json) | V0.4 | — | 预览外部 Agent 的历史记录 |
| 07C | [批量移到项目列表](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/07C.json) | V0.4 | — | 批量移入项目与同名会话识别 |
| 07D | [返回项目列表，可撤销](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/07D.json) | V0.4 | — | 导入记录的计数联动与撤销 |
| 07E | [按 Agent 筛选](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/07E.json) | V0.4 | — | 按来源 Agent 筛选 |
| 07F | [置顶或移回历史会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/07F.json) | V0.4 | — | 移回导入历史，项目整理和置顶归 V1.0 |
| 07G | [按偏好展开历史会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/07G.json) | V0.4 | — | 导入历史展开态，持久偏好归 V0.5 |
| 08 | [新建项目](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/08.json) | V0.1.0-mock | R02 仅取项目路径和名称确认区 | V1.0 新建项目表单与图标定制 |
| 09 | [选择工作模式](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/09.json) | V0.1.0-mock | R04 单 Codex、新建输入区、只读分支及默认权限 | 团队与并行对比另排 |
| 09A | [未接入 Agent 时新建会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/09A.json) | V0.1.0-mock | R01、R04 未连接时禁发，保留项目与输入 | V0.5 从设置管理接入 |
| 10 | [整理会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/10.json) | V0.4 | — | 先复用归档菜单项，V1.0 补置顶、重命名与跨项目移动 |
| 11 | [跨项目搜索](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/11.json) | V1.0 | — | 跨项目全文搜索与分组结果 |

## 03 模型调度（8）

| 编号 | 画面与标注 | 最早复用 | 首版采用区域 | 推迟内容或范围限制 |
| --- | --- | --- | --- | --- |
| 12 | [管理模型目录](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/12.json) | V0.5 | — | 模型目录、提供商筛选与启停 |
| 13 | [添加模型](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/13.json) | V0.5 | — | 模型新增与取消 |
| 14 | [固定模型或自动轮询](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/14.json) | V0.1.0-mock | R04 仅取 Codex 已启用的固定模型选项 | V0.3 轮询选项与负载提示 |
| 15 | [预览本次分配](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/15.json) | V0.3 | — | 轮询预览与确认占用 |
| 16 | [下一项任务如何分配](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/16.json) | V0.3 | — | 新任务分配与负载更新 |
| 17 | [结束会话，释放占用](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/17.json) | V0.3 | — | 会话结束释放名额，首版停止仅针对当前回复 |
| 18 | [配置轮询池](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/18.json) | V0.3 | — | 模型池及并发上限，设置中心入口归 V0.5 |
| 19 | [查看调度记录](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/19.json) | V0.3 | — | 分配记录与跳过原因 |

## 04 对话审查（10）

| 编号 | 画面与标注 | 最早复用 | 首版采用区域 | 推迟内容或范围限制 |
| --- | --- | --- | --- | --- |
| 20 | [就地回答当前问题](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/20.json) | V0.1.0-mock | R06 当前会话单选，明确确认后才继续 | V0.3 并发进度与专注提示 |
| 21 | [原会话继续执行](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/21.json) | V0.1.0-mock | R05、R06 记录已选答案并继续原对话 | V0.4 交接悬浮球，V0.5 快捷提交 |
| 21A | [在工作间隙提醒](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/21A.json) | V0.3 | — | 工作间隙提醒与批次摘要 |
| 22 | [集中处理后台请求](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/22.json) | V0.1.0-mock | R06 待处理列表、返回原会话与保留草稿 | V0.3 跨任务聚合与提醒策略 |
| 23 | [单独授权构建命令](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/23.json) | V0.1.0-mock | R07 展示命令和影响，仅本次允许或拒绝 | 终端执行与持续授权不在首版 |
| 24 | [会话内终端](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/24.json) | 另排 | — | 独立终端另排，首版仅展示命令和输出 |
| 25 | [逐文件审查差异](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/25.json) | V0.1.0-mock | R10 文件列表与只读增删差异 | 放大、已阅进度和批量操作另排 |
| 26 | [配置快捷提交](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/26.json) | V0.5 | — | 快捷提交设置、目标分支与同步 |
| 27 | [设置中心与常规偏好](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/27.json) | V0.5 | — | 常规偏好、外观、默认应用与启动方式 |
| 28 | [深色模式](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/28.json) | V0.5 | — | 深色主题及明暗切换 |

## 05 多 Agent（11）

| 编号 | 画面与标注 | 最早复用 | 首版采用区域 | 推迟内容或范围限制 |
| --- | --- | --- | --- | --- |
| 29 | [配置团队协作](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/29.json) | 另排 | — | 团队成员选择与主控配置 |
| 30 | [查看团队分工](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/30.json) | 另排 | — | 团队分工与协作输入区 |
| 30A | [团队主控配置提交](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/30A.json) | 另排 | — | 团队主控的提交配置，单会话提交归 V0.5 |
| 30B | [团队主控接收提交请求](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/30B.json) | 另排 | — | 团队提交指令与主控回执 |
| 31 | [发起并行对比](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/31.json) | 另排 | — | 多方案独立运行，V0.3 仅提供工作树并发基础 |
| 32 | [聚焦需要回答的一路](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/32.json) | 另排 | — | 并行对比的单路等待及进度 |
| 32A | [按需查看执行记录](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/32A.json) | 另排 | — | 对比各路执行记录 |
| 33 | [先看共识，再看差异](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/33.json) | 另排 | — | 多方案共识与差异 |
| 33A | [按目标核对证据](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/33A.json) | 另排 | — | 按目标核对不同方案的证据 |
| 34 | [对照代码再采纳](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/34.json) | 另排 | — | 跨方案代码对照与采纳 |
| 34A | [明确采纳的对象](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/34A.json) | 另排 | — | 采纳对象及结果反馈 |

## 06 我的 Bot（9）

| 编号 | 画面与标注 | 最早复用 | 首版采用区域 | 推迟内容或范围限制 |
| --- | --- | --- | --- | --- |
| 35 | [创建 Bot](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/35.json) | V1.0 | — | 自建 Bot 与宿主选择 |
| 36 | [宿主 Agent 的高级选项](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/36.json) | V1.0 | — | 宿主提示词与工具权限，业务 MCP 另排 |
| 37 | [子 Agent 的高级选项](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/37.json) | V1.0 | — | 子 Agent 提示词与工具权限，业务 MCP 另排 |
| 38 | [切换 Bot](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/38.json) | V1.0 | — | 多个自建 Bot 间切换 |
| 39 | [从示例或自由对话开始](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/39.json) | V0.2 | — | 默认 Bot 主页、内置示例与对话 |
| 40 | [整理首页示例](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/40.json) | V1.0 | — | 首页示例排序、增删与显隐 |
| 41 | [编辑示例卡片](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/41.json) | V1.0 | — | 自定义示例的图标、标题和输入内容 |
| 42 | [可选项目范围](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/42.json) | V0.2 | — | 默认 Bot 的可选项目范围 |
| 43 | [选择子 Agent](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/43.json) | V0.2 | — | 执行者位置先固定 Codex，V0.4 开放第二个 Agent |

## 07 本地报告（9）

| 编号 | 画面与标注 | 最早复用 | 首版采用区域 | 推迟内容或范围限制 |
| --- | --- | --- | --- | --- |
| 44 | [从独立会话交接](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/44.json) | V0.1.0-mock | R08 仅取原会话 Markdown 报告卡与复制路径 | V0.2 交给默认 Bot，V0.4 第二个执行者 |
| 45 | [从会话添加报告](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/45.json) | V0.2 | — | 从来源会话选择并预览多份报告 |
| 46 | [一次粘贴多条路径](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/46.json) | V0.2 | — | 粘贴多条完整路径，串行关联 |
| 47 | [核对三个来源会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/47.json) | V0.2 | — | 多项来源核对与逐项授权，串行推进 |
| 48 | [查看 Markdown 原文](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/48.json) | V0.1.0-mock | R08 当前会话的 Markdown 报告正文与来源 | V0.2 多份报告预览与切换 |
| 49 | [只授权当前方案](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/49.json) | V0.1.0-mock | R09 单份方案的根因、范围及批准动作 | V0.2 Bot 批次的逐项决定 |
| 50 | [回到来源会话修改](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/50.json) | V0.1.0-mock | R09 原 Codex 会话获准后继续，保留分析记录 | V0.2 Bot 回跳，V0.4 多执行者 |
| 51 | [外部文件重新关联](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/51.json) | V0.2 | — | 区分外部同名文件与原会话报告 |
| 51A | [外来报告先确认项目](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/51A.json) | V0.2 | — | 确认外来报告项目后新建会话 |

## 08 任务分发（14）

| 编号 | 画面与标注 | 最早复用 | 首版采用区域 | 推迟内容或范围限制 |
| --- | --- | --- | --- | --- |
| 52 | [按标题下发分析](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/52.json) | V0.2 | — | 每行一个标题，默认 Bot 串行派发 |
| 53 | [按项目并发分析](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/53.json) | V0.2 | — | 先复用项目与子任务行，V0.3 才并发分析 |
| 53A | [轮询池满载时排队](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/53A.json) | V0.3 | — | 容量满载、等待名额和自动恢复 |
| 54 | [只追问缺少的信息](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/54.json) | V0.2 | — | 缺少项目时追问，V0.3 其他会话并行执行 |
| 55 | [查看回传的修改方案](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/55.json) | V0.2 | — | 默认 Bot 展示子会话回传方案 |
| 56 | [在待处理里核对写入](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/56.json) | V0.1.0-mock | R06、R09 单方案待处理与授权结果 | V0.2 Bot 与待处理共用决定 |
| 57 | [回到原会话补充要求](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/57.json) | V0.1.0-mock | R05、R09 原会话补充要求并重新分析 | V0.2 由 Bot 跳回来源会话 |
| 57A | [方案更新，旧版失效](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/57A.json) | V0.1.0-mock | R09 方案更新时旧批准失效 | V0.2 批次方案同步更新 |
| 58 | [批准新版，续接原会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/58.json) | V0.1.0-mock | R09 仅批准当前版本，在原会话续改 | V0.2 多任务串行续接 |
| 59 | [执行中追加任务](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/59.json) | V0.2 | — | 执行时追加标题，先串行，V0.3 并发 |
| 60 | [一次查看执行结果](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/60.json) | V0.2 | — | 按子任务汇总结果和来源 |
| 61 | [导出执行结果](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/61.json) | V0.2 | — | 批次 Markdown 汇总，导出文件另排 |
| 62 | [可选扩展 · 只读 MR 检视](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/62.json) | 另排 | — | 通过业务 MCP 获取 MR 并分发检视 |
| 62A | [按风险查看检视结果](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/62A.json) | 另排 | — | 汇总 MR 风险及行级检视意见 |

## 09 专注调度（13）

| 编号 | 画面与标注 | 最早复用 | 首版采用区域 | 推迟内容或范围限制 |
| --- | --- | --- | --- | --- |
| F01 | [8 项任务，2 个决定](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/F01.json) | V0.3 | — | 按决定聚合待处理与并发任务 |
| F02 | [按需展开 8 项任务](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/F02.json) | V0.3 | — | 展开多个会话的执行阶段 |
| F03 | [静默收集后台结果](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/F03.json) | V0.3 | — | 静默记录审批、测试与完成事件 |
| F04 | [回到单项代码审查](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/F04.json) | V0.3 | — | 专注审查位置与折叠的后台决定 |
| F05 | [自己选择提醒时机](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/F05.json) | V0.3 | — | 选择工作间隙或持续摘要 |
| F06 | [标记已查看后再提醒](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/F06.json) | V0.3 | — | 审查告一段落时显示摘要 |
| F07 | [为三项只读分析选择项目](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/F07.json) | V0.3 | — | 多项只读任务共用项目选择 |
| F08 | [单独核对订单方案](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/F08.json) | V0.1.0-mock | R09 单项写入范围、分支和方案核对 | V0.3 批量决策中的单项展开 |
| F09 | [审批时收到新版](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/F09.json) | V0.1.0-mock | R09 仅取版本变化后停用旧批准的提示 | V0.3 专注审查中的并发更新 |
| F10 | [核对最新范围后决定](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/F10.json) | V0.1.0-mock | R09 核对新版后仅允许本项或拒绝 | V0.3 决策队列与稍后处理 |
| F11 | [区分已授权与已完成](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/F11.json) | V0.1.0-mock | R09 区分已授权、修改中和已完成 | V0.3 多项决定的合并回执 |
| F12 | [恢复第 42 行和草稿](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/F12.json) | V0.3 | — | 返回审查行、滚动位置与文字选区 |
| F13 | [另一分支 · 整批都在等待](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/F13.json) | V0.3 | — | 整批等待时仅提前提示一次 |

## 10 空间回收（10）

| 编号 | 画面与标注 | 最早复用 | 首版采用区域 | 推迟内容或范围限制 |
| --- | --- | --- | --- | --- |
| 63 | [从历史任务进入](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/63.json) | V0.4 | — | Bot 历史任务中的回收入口 |
| 64 | [预览安全回收范围](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/64.json) | V0.4 | — | 预估释放空间与保护项 |
| 65 | [查看保护原因](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/65.json) | V0.4 | — | 工作区保护原因与未提交改动 |
| 66 | [选择回收方式](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/66.json) | V0.4 | — | 只归档或同时清理工作树 |
| 66A | [按项目核对一次](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/66A.json) | V0.4 | — | 按项目确认可清理的工作区 |
| 67 | [查看回收结果](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/67.json) | V0.4 | — | 清理结果及跳过的保护项 |
| 67A | [只归档，保留工作区](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/67A.json) | V0.4 | — | 仅归档并保留工作树 |
| 68 | [找回已归档会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/68.json) | V0.4 | — | 查找已归档会话与变更记录 |
| 69 | [恢复原会话和工作区](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/69.json) | V0.4 | — | 从归档恢复会话和工作区 |
| 69A | [回到归档前的工作](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/69A.json) | V0.4 | — | 归档恢复后继续，首版只恢复自建未归档记录 |

## 11 安全护栏（5）

| 编号 | 画面与标注 | 最早复用 | 首版采用区域 | 推迟内容或范围限制 |
| --- | --- | --- | --- | --- |
| S01 | [敏感仓库仅用内部模型](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/S01.json) | 另排 | — | 敏感仓库的内部模型范围，仅静态参考 |
| S02 | [白名单仓库可选外部模型](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/S02.json) | 另排 | — | 白名单仓库的模型范围，仅静态参考 |
| S03 | [查询仓库白名单](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/S03.json) | 另排 | — | 组织白名单查询，仅静态参考 |
| S04 | [拦截含敏感附件的外部请求](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/S04.json) | 另排 | — | 含敏感附件时的拦截提示，仅静态参考 |
| S05 | [Bot 跨仓分发与排队](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/S05.json) | 另排 | — | 跨仓分发和受限排队，仅静态参考 |

## 12 设置中心（8）

| 编号 | 画面与标注 | 最早复用 | 首版采用区域 | 推迟内容或范围限制 |
| --- | --- | --- | --- | --- |
| P01 | [通知与专注](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/P01.json) | V0.5 | — | 设置中心的通知偏好，工作间隙提示归 V0.3 |
| P02 | [Codex 接入与历史索引](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/P02.json) | V0.1.0-mock | R01 仅取 Codex 连接状态文案 | V0.4 历史索引，V0.5 设置详情 |
| P03 | [项目与会话偏好](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/P03.json) | V0.5 | — | 默认模式、历史与工作树偏好 |
| P04 | [默认打开方式](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/P04.json) | V0.5 | — | 网页和 Markdown 的默认外部工具 |
| P05 | [深色外观与打开方式](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/P05.json) | V0.5 | — | 默认打开方式的深色预览与保存 |
| P06 | [关于 Argus](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/P06.json) | V0.1.0-mock | R12 仅取 Windows 版本与 Mock 演示标识 | V0.5 关于页面，V1.0 安装升级 |
| P07 | [编辑个人资料](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/P07.json) | V0.5 | — | 本机个人资料编辑 |
| P08 | [企业安全护栏](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/P08.json) | 另排 | — | 企业白名单只读设置，仅静态参考 |

## 13 聊天窗口（20）

| 编号 | 画面与标注 | 最早复用 | 首版采用区域 | 推迟内容或范围限制 |
| --- | --- | --- | --- | --- |
| C01 | [对话主窗口与多行输入](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C01.json) | V0.1.0-mock | R05、R11、R12 消息及恢复位置、输入区与发送键位 | V0.4 第二个 Agent，V0.5 完整富文本 |
| C02 | [思考摘要](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C02.json) | V0.5 | — | 思考摘要与耗时折叠 |
| C03 | [工具调用与输出](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C03.json) | V0.1.0-mock | R07、R10 命令记录和只读测试输出 | V0.5 复杂工具记录与参数复制 |
| C04 | [语法高亮代码](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C04.json) | V0.1.0-mock | R10 代码内容、行号与语法高亮 | V0.5 行内代码块放大与换行控件 |
| C05 | [图表与数据表](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C05.json) | V0.5 | — | 图表与数据表切换 |
| C06 | [消息内图片](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C06.json) | V0.5 | — | 消息内图片 |
| C07 | [放大消息内图片](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C07.json) | V0.5 | — | 图片放大与保存 |
| C08 | [流程图](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C08.json) | V0.5 | — | 流程图渲染 |
| C09 | [Mermaid 源码](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C09.json) | V0.5 | — | Mermaid 源码与图形切换 |
| C10 | [正文、列表与引用](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C10.json) | V0.1.0-mock | R08 仅取报告的标题、列表与引用格式 | V0.5 所有消息的富文本排版 |
| C11 | [行内网址与文件链接](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C11.json) | V0.1.0-mock | R08、R10 报告路径复制与会话内代码引用 | V0.5 网址、Markdown 外部打开 |
| C12 | [网站缩略图与访问地址](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C12.json) | V0.5 | — | 网站卡片、访问地址和浏览器跳转 |
| C13 | [悬停查看文件打开方式](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C13.json) | V0.1.0-mock | R08 仅取完整 Markdown 路径和复制按钮 | V0.5 默认应用提示与外部打开 |
| C14 | [服务停止与临时文件清理](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C14.json) | V0.5 | — | 失效网址与临时文件提示 |
| C15 | [深色模式下的图表](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C15.json) | V0.5 | — | 图表深色样式 |
| C16 | [深色模式下的代码](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C16.json) | V0.5 | — | 代码块深色样式 |
| C17 | [在右侧预览会话代码](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C17.json) | V0.1.0-mock | R10 当前会话源码的右侧只读标签、行号和高亮 | 不导入外部文件 |
| C18 | [切换到 PowerShell 脚本](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C18.json) | V0.1.0-mock | R10 复用标签切换会话内脚本，仅显示文本 | 不运行脚本 |
| C19 | [深色代码预览](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C19.json) | V0.5 | — | 右侧代码预览的深色样式 |
| C20 | [从代码返回文件变更](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C20.json) | V0.1.0-mock | R10 代码标签与文件变更之间切换 | 不扩展成独立文件浏览器 |

## 14 会话快捷操作（22）

| 编号 | 画面与标注 | 最早复用 | 首版采用区域 | 推迟内容或范围限制 |
| --- | --- | --- | --- | --- |
| H01 | [Codex 额度用尽](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H01.json) | V0.4 | — | 额度不足与 Agent 切换入口，不能替代断线恢复 |
| H01A | [悬停展开快捷操作](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H01A.json) | V0.4 | — | 悬浮球与交接扇区，提交扇区归 V0.5 |
| H01B | [切换到新会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H01B.json) | V0.4 | — | 新建接手会话、核对分支和进度 |
| H01C | [交给已有会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H01C.json) | V0.4 | — | 筛选并选择已有空闲会话 |
| H01D | [接手并继续开发](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H01D.json) | V0.4 | — | 交接卡与接手后的继续开发 |
| H01E | [回看原会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H01E.json) | V0.4 | — | 只读回看与返回接手会话 |
| H01F | [预览代码时切换 Agent](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H01F.json) | V0.4 | — | 代码预览与交接菜单共存 |
| H01G | [确认业务选择后交接](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H01G.json) | V0.4 | — | 传递已确认的业务要求，保留原草稿与授权 |
| H01H | [回看交接时的变更](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H01H.json) | V0.4 | — | 回看交接当时的只读变更 |
| H01I | [深色模式下切换 Agent](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H01I.json) | V0.5 | — | 交接弹窗的深色样式 |
| H02 | [可提交的项目会话](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H02.json) | V0.5 | — | 提交前状态行、源分支与改动数量 |
| H02A | [首次使用快捷提交](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H02A.json) | V0.5 | — | 首次使用与重新配置的提示 |
| H02B | [选择 git push](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H02B.json) | V0.5 | — | 推送到同名或指定分支 |
| H02C | [选择企业 PR 目标](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H02C.json) | V0.5 | — | 企业 git mr 的目标分支 |
| H02D | [提交前同步目标分支](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H02D.json) | V0.5 | — | 提交前可选 fetch 与 rebase |
| H02E | [预览提交提示词](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H02E.json) | V0.5 | — | 核对提交提示词和执行顺序 |
| H02F | [复用已保存的提交配置](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H02F.json) | V0.5 | — | 复用配置，单击发送或 Ctrl 加左键重配 |
| H02G | [当前会话接收提交请求](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H02G.json) | V0.5 | — | 当前会话接收提示词，未纳入的改动在回复中说明 |
| H02H | [重新配置推送分支](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H02H.json) | V0.5 | — | 重新配置分支与同步选项 |
| H02I | [向指定分支发起推送](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H02I.json) | V0.5 | — | 发送指定分支的推送请求 |
| H02J | [额度不足时仅保存配置](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H02J.json) | V0.5 | — | 额度不足时仅保存配置 |
| H02K | [深色模式下预览提交提示词](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/H02K.json) | V0.5 | — | 提交提示词的深色预览 |
