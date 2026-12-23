# 我的 Bot V5 · 分项复验

[原型操作与判据](117-bot-v5-review.md) · [工程记录](118-bot-v5-delivery.md) · [OpenSpec](../openspec/changes/refactor-bot-conversations/tasks.md)

## Windows 运行截图

每个版本使用该次 Windows WebView2 原生宿主截图。对照左侧为 V5 原型，右侧为对应版本。Windows 自检使用临时配置、测试项目、真实 CLI 与本地响应服务。链接由同一提交的发布作业生成，验收时须核对发布版本、目标提交及附件。构建期间链接可能尚未可用。

| 工单 | V5 图号与截图内容 | Windows x64 体验版 | 运行证据 |
| --- | --- | --- | --- |
| BV5-01 | 01 创建 | [0.6.0.113](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.113) | [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.113/Windows.png) · [对比图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.113/Comparison.png) |
| BV5-02 | 02 首页与草稿 | [0.6.0.114](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.114) | [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.114/Windows.png) · [对比图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.114/Comparison.png) |
| BV5-03 | 04 分工建议 | [0.6.0.115](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.115) | [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.115/Windows.png) · [对比图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.115/Comparison.png) |
| BV5-04 | 23 委派回执 | [0.6.0.116](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.116) | [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.116/Windows.png) · [对比图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.116/Comparison.png) |
| BV5-05 | 12 业务决定 | [0.6.0.117](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.117) | [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.117/Windows.png) · [对比图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.117/Comparison.png) |
| BV5-06 | 16 结果汇总 | [0.6.0.118](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.118) | [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.118/Windows.png) · [对比图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.118/Comparison.png) |
| BV5-07 | 17 修改确认 | [0.6.0.119](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.119) | [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.119/Windows.png) · [对比图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.119/Comparison.png) |
| BV5-08 | 24 重开后查询与历史 | [0.6.0.120](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.120) | [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.120/Windows.png) · [对比图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.120/Comparison.png) |
| BV5-08 | 24 重开后进度摘要与来源 | [0.6.0.121](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.121) | [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.121/Windows.png) · [对比图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.121/Comparison.png) |
| BV5-08 | 24 进度逐行显示与历史 | [0.6.0.122](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.122) | [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.122/Windows.png) · [对比图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.122/Comparison.png) |

## 共用界面逐图记录

在「Mock 体验 → 我的 Bot」选择场景，按需展开卡片、抽屉和确认框。下表点击图号可看 1360 × 900 的 Chromium 运行截图，取自 0.6.0.120 前端，使用固定样例数据。每个场景独立加载。场景之间的顺序不证明真实时间、子进程执行或 Git 操作。样例里执行者、问题单、测试数字及 MR 仅用于核对显示。Windows 另走正常的创建、规划、审批、收齐和重开路径。

| 运行图 | 实际观察 | 其他证据或保留差异 |
| --- | --- | --- |
| [01](evidence/bot-v5/mock/01.png) | 创建巡检助手，展开高级选项，固定规则不可关闭 | Windows 核对创建及角色切换 |
| [02](evidence/bot-v5/mock/02.png) | 空对话与示例、项目、子 Agent | Windows 点击示例追加原草稿并编辑，不发送 |
| [03](evidence/bot-v5/mock/03.png) | 讨论返回列表时相似现象，无任务卡 | 主控限用户材料，线上自由表达待现场复验 |
| [04](evidence/bot-v5/mock/04.png) | 六条来源、五项分工，尚未派发 | Windows 用已有六单数据从四项修订到五项 |
| [05](evidence/bot-v5/mock/05.png) | 调整分工，取消退款和订单，开始按钮计三项 | TestReadSelection 核对只读子集，真实操作需明确勾选 |
| [06](evidence/bot-v5/mock/06.png) | 执行数 3，追问不挤走任务卡 | 项目查询读取账本，返回状态和已有摘要 |
| [07](evidence/bot-v5/mock/07.png) | 翻页歧义显示两个候选，待用户选择 | 真实候选依据单号、标题或验收点匹配，非语义排序 |
| [08](evidence/bot-v5/mock/08.png) | 关联搜索任务，仍为五项 | 仅凭执行者消息状态确认送达，实际服务仍需复验 |
| [09](evidence/bot-v5/mock/09.png) | 满额时登录任务排第一，提供取消 | 仅通过样例观察排队提示 |
| [10](evidence/bot-v5/mock/10.png) | 分页完成，登录补位，三项执行 | Go 主流程核对名额、排队及独立执行 |
| [11](evidence/bot-v5/mock/11.png) | 转交原因、另拟方案、暂不处理 | 当前从来源会话继续追问，未增加第二个常驻输入区 |
| [12](evidence/bot-v5/mock/12.png) | 等待决定时无默认选择 | Windows 使用退款规则样例，待处理中心确认 |
| [13](evidence/bot-v5/mock/13.png) | 新对话定位同一待答，回到原对话 | Go 验证答复引用原批次，跟进对话未新增批次 |
| [14](evidence/bot-v5/mock/14.png) | 活动记录可见唤醒、消费和待机 | Windows 检查活动，宿主按消费位置恢复 |
| [15](evidence/bot-v5/mock/15.png) | 三项已分析，登录仍待核实 | 样例展示待核实，不以文字答复代替执行结果 |
| [16](evidence/bot-v5/mock/16.png) | 四项汇总，暂缓不计完成，直接核对修改范围 | Go 两次读取均为同一份汇总。真实摘要摘取回复首行 |
| [17](evidence/bot-v5/mock/17.png) | 选搜索、分页两项，展示仓库、文件、分支及基线 | Windows 预检 sum.js。真实每项每轮一个源文件，应用及测试分开授权 |
| [18](evidence/bot-v5/mock/18.png) | 分项测试记录与集成验证入口 | TestFiveTaskIntegration 另核独立树与集成 |
| [19](evidence/bot-v5/mock/19.png) | 仅选搜索创建 MR，复核目标 main 与远端 | 预览不调用提交，其他分支留在本地 |
| [20](evidence/bot-v5/mock/20.png) | 搜索回执和未交付分页 | 推送临时裸仓库，企业 git mr 仅核对命令契约 |
| [21](evidence/bot-v5/mock/21.png) | 等待 DSH，可取消或改选，无主控接管 | 仅核对静态状态 |
| [22](evidence/bot-v5/mock/22.png) | 七项任务，导出任务独立只读 | 实际 DSH 恢复、能力复核与首次投递留 GA-03 |
| [23](evidence/bot-v5/mock/23.png) | 详情给出任务、独立执行、会话和回执 | Windows 用受控子会话追到来源 |
| [24](evidence/bot-v5/mock/24.png) | 历史对话按对话列出两批和零批 | Windows 重开后新对话查进度，再打开首批汇总 |
| [25](evidence/bot-v5/mock/25.png) | 固定权限说明可返回创建 | Windows 打开权限说明后保留名称并创建 |

## 验证口径与 GA-03

- 在 Linux 运行前端 verify、Go 主流程及 OpenSpec 严格校验。TestCodexConversation 使用官方 Codex CLI 与本地响应，贯穿主控规划、修订、跨对话查询、业务决定、并发、收齐、修改与交付。TestProjectConversationJournal 核对文本草稿重开。每个 Windows 构建在 Actions 另做安装、升级、便携、现场包和普通会话回归。
- 真实主控目前为可信安装的 Codex。隔离依赖该 CLI 的受限启动能力。子 Agent 的分析依据以实际交付的材料为准，不能据此推断已检查整个仓库。主控对意图的识别基于中文指令规则，后续现场采集真实表达。产品保留现有工作区导航，原型的项目、人员名及文案没有硬编码到真实界面。旧六单样例保留独立回归入口。
- GA-03 待实际设备和外部服务验证。用自有项目核对 DPI、原库升级和重开，真实账号完成多 Agent 分流、同会话补充和回执定位，核对目标企业远端及 MR 编号。不得用本地响应、模拟安装状态或样例 MR 代替。未取得用户确认前不发正式版。
