# Argus UI 二次复核与验收补充建议

复核基点为 [main · 4c0c56b](https://github.com/tppioneer/Argus/commit/4c0c56b4b0d591b77296abac7e7e836d9b276869) 和 [viewshot-v2 · abe1d6d](https://github.com/tppioneer/Argus/tree/abe1d6dc958806c1889facd8651ba93fe02df9d7)。主线的 [64 号验收表](https://github.com/tppioneer/Argus/blob/4c0c56b4b0d591b77296abac7e7e836d9b276869/docs/64-viewshot-v2-review.md) 已覆盖全部 124 个变更编号。建议在现有工单补以下四项，并记录一次 V0.2 开发前的 Mock 整体验收。四项均来自原型演练，未运行真实 Git 操作。

## 主会话可直接采用的验收条件

| 对应验收项 | 展开后观察到的行为 | 建议补充的验收条件 |
| --- | --- | --- |
| UI-12、UI-24 追加授权 | 首批选择「自动创建 MR」，执行中追加独立问题 #1057，演练直接产生 MR !206 | 新增任务单独核对授权。明确请求的只读分析可先排队。未获覆盖该任务的许可时，不能写入、提交、推送或创建 MR。其他任务继续 |
| UI-06、UI-24 自动交付 | 计划确认页显示项目、任务和最高动作，未列明仓库、目标分支与来源分支生成规则 | 在确认前展示仓库、任务集合、来源分支规则、远端目标及最高动作。目标不明确或后续提升级别时重新确认选中分支 |
| UI-24 分批交付 | 一条分支「仅提交」完成后，清单重新全选六条并切换到「提交并创建 MR」 | 保留仍适用的选择或清空勾选。禁止自动扩大选择范围或提高交付级别。跳过已完成步骤，未选分支保持原状态 |
| UI-02 首次答复 | 画面 20 首次进入时已选中推荐项，确认按钮可用，仍需点击才提交 | 新请求无预选，主动选择或填入有效自定义答案后才可确认。收起再展开保留用户输入。重新选择回填原值，已消费请求只能通过新有效请求更正 |

前两项和第四项已有主线设计依据，适合补入对应 UI 行的可观察结果。第三项是本次新提出的交互建议。

## 复现路径与截图

### 1. 新增任务和原批次的权限

打开六单演练，选择「自动创建 MR」，将 #1053、#1054 拆开，确认五项。执行中发送「再帮我处理 #1056 和 #1057」，推进两次。#1056 在原授权范围内补入上传任务。#1057 独立成为任务 06，未再次核对授权就出现了模拟 MR !206。

[追加后排队](ui-review-4c0c56b/append.png) · [自动交付回执](ui-review-4c0c56b/auto-receipt.png) · [主线新增项规则](https://github.com/tppioneer/Argus/blob/4c0c56b4b0d591b77296abac7e7e836d9b276869/docs/63-my-bot-architecture.md#L73) · [OpenSpec](https://github.com/tppioneer/Argus/blob/4c0c56b4b0d591b77296abac7e7e836d9b276869/openspec/changes/plan-project-bot/specs/bot-orchestration/spec.md#L17-L19)

### 2. 确认自动交付的范围

在同一演练中，派发前查看拆分方案 v2。底部显示「自动创建 MR · 业务决策仍需确认」，原型将 MR 目标固定为 main。正式客户端要在生效前明确展示目标并核对范围。

[确认页](ui-review-4c0c56b/auto-confirm.png) · [原型目标](https://github.com/tppioneer/Argus/blob/abe1d6dc958806c1889facd8651ba93fe02df9d7/frontend/src/features/bot/SixLive.tsx#L312) · [主线自动交付约定](https://github.com/tppioneer/Argus/blob/4c0c56b4b0d591b77296abac7e7e836d9b276869/docs/63-my-bot-architecture.md#L117)

### 3. 部分交付后再次打开清单

使用默认「修改与测试」，完成八单六任务。取消全选，只勾选 fix/orbit-1051，选择「仅提交」并确认。返回后界面显示已选 6 条分支、18 个文件，动作升为「提交并创建 MR」。本次只有上传分支收到模拟本地提交回执，其他分支仍未执行，下一次仍需确认。

[确认前](ui-review-4c0c56b/single.png) · [返回后](ui-review-4c0c56b/reset.png) · [选择状态](https://github.com/tppioneer/Argus/blob/abe1d6dc958806c1889facd8651ba93fe02df9d7/frontend/src/features/bot/sixPlan.ts#L344) · [交付动作](https://github.com/tppioneer/Argus/blob/abe1d6dc958806c1889facd8651ba93fe02df9d7/frontend/src/features/bot/SixLive.tsx#L440)

### 4. 区分推荐、已选和已确认

从全新浏览器上下文打开登录会话。未操作单选项时，「验证邮箱后关联已有账号」已选中，点击确认即可发送。主线已有「推荐只作标注，未选不能提交」的要求。回归时分别检查首次打开、收起重开和回答后更正。

[初始状态](ui-review-4c0c56b/preset.png) · [原型默认选择](https://github.com/tppioneer/Argus/blob/abe1d6dc958806c1889facd8651ba93fe02df9d7/frontend/src/features/thread/Chat.tsx#L144-L156) · [主线前端约定](https://github.com/tppioneer/Argus/blob/4c0c56b4b0d591b77296abac7e7e836d9b276869/docs/04-frontend.md#L99)

## V0.2 开发前的 Mock 验收

[当前路线图](https://github.com/tppioneer/Argus/blob/4c0c56b4b0d591b77296abac7e7e836d9b276869/docs/02-roadmap.md) 将入口、滚动和位置恢复交给 LIVE-05，固定确认区归 LIVE-06，方案和命令归 LIVE-07。建议在 V0.2 开发前单列一次 Mock 客户端整体验收，串起普通会话、待处理、设置、归档、Bot 示例和分支交付预览。记录安装包版本、界面证据、通过项和待办。保持真实能力的既定分期，避免将演练结果登记为真实业务通过。

## 覆盖与验证说明

- main 从 23043ec 到 4c0c56b 仅更新 9 份文档与规格，客户端代码未变化。[前次 50 项清单](ui-viewshot-v2-vs-main.md) 按界面行为比较产品与原型。本次复核按冻结版至新版的画面编号统计。
- 原型从 159 个画面增至 182 个，新增 23 个、修改既有规格 101 个。27 组验收项覆盖 124 个不同编号，无遗漏、无重复。核对了对应规格的图像哈希、引用路径和 10 张客户区图。
- Windows Chromium 161.0.8219.4，1416 × 900，2 倍采样。176 个常规画面无场景脚本错误，按单图 0.5% 阈值通过 129 张。122 张新图及改图的差异像素均为零。
- 47 张超过阈值的图含仅修改说明的 67A、H02G 和另 45 张旧图。用冻结版 design-v0.0.1 在同环境重跑，47 张实测 PNG 与 v2 的实测 PNG 逐张字节一致。与存档图偏差的原因尚未定位。未进行原生安装包或真实服务验收。
- [展开式复核报告](ui-review-4c0c56b/review.html) 附 124 个画面的操作、预期、原图、脚本与实测差异。在本地浏览器打开 HTML，并保留同目录的六张截图。
