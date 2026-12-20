# Q04 · 等待回复与重新连接

依据 R05、R06、R07、R09、R11 复核消息归属和用户决定。现有 Windows 模拟器在提交后写入工作区，再发事件。提交者可以在结果未明确时点「核对结果」。若此时用户切到待处理，列表中操作已锁定，原来的核对入口被遮住。应在待处理页保留同一状态提示及操作。不新增快捷键，不改变未决项数量和草稿。

## 界面与状态

工作台只呈现一个活动提示区。原页面不活跃时，把同一个提示渲染在待处理的标题与列表之间。连接断开时先重连，成功后再核对。收到核对结果只更新提示和快照。申请许可与核对回执仍是独立动作，不从恢复入口重新发送决定。审批信息变化时必须按新的请求重新核对。

## 验收交互

使用独立 Mock 工作台演示流式收取、离线、补齐、再次恢复和明确答复。审批或许可从 UI 提交，模拟服务保存决定后丢失回执，先显示待核实，再从待处理联网并核对。每次恢复后比对提交的原请求和仅有的一次结果。在另一轮模拟任务中展示新方案替换、文件范围变化和基线变化，分别确认先前操作不能批准。演练只在 UI 层进行，不启动外部程序，也不写入用户的业务目录。

## 本地验收记录

执行 `npm --prefix frontend run verify:recovery -- --delivery`，使用独立浏览器与模拟服务。修改仅限提示位置、重新连接文案与来源。交互演练的服务时序由 scripts/delivery-demo.ts 驱动，生产入口不包含它。网页刷新按临时浏览器存储恢复。下面的实拍属于 Chromium，不代表真实网络或 Agent。

| 项目 | 界面和数据结果 |
| --- | --- |
| R05-B | 第二段后停止，晚到的旧分片没有改变正文。明确重试后原两段仍可辨认，新的完整回复各段仅出现一次。 |
| R06-C | 在会话选中，经待处理确认。用同一请求的迟到答案到达时，当前已是报告审批，旧答复无效，原快照不变。 |
| R07-B | 先收到[目录变更](evidence/q04-browser/command-updated.png)，旧动作失效，再双击仅本次。只形成一条允许记录，下一轮[重新请求许可](evidence/q04-browser/permission-required-again.png)。 |
| R09-B | 批准 v2 连续点击两次，只发出一次有效决定。重复送达同一标识得到原回执，快照未改变。批准和命令各留一条决定，[仅生成一个结果](evidence/q04-browser/decisions-restored.png)。 |
| R09-C | 审批期间分别展示[报告替换](evidence/q04-browser/proposal-replaced.png)、[文件变化](evidence/q04-browser/scope-updated.png)和[基线变化](evidence/q04-browser/baseline-updated.png)。旧版请求被服务拒绝，文件及基线变化由已打开的卡片禁止批准，已有结果不变。 |
| R11-A | 模拟断线期间补上第三段。重连后再次收到旧分片，仍有[游标缺口](evidence/q04-browser/stream-incomplete.png)时没有完成标记。补齐状态后[两次分析输出](evidence/q04-browser/stream-restored.png)分别为原两段和新三段。 |
| R11-C | 决定已被服务接受但回执未到时，待处理页分别显示[方案审批](evidence/q04-browser/approval-pending.png)或[命令许可](evidence/q04-browser/permission-pending.png)。第一次[无法核对](evidence/q04-browser/approval-unverified.png)时仍保留锁。再次读取成功后刷新，原记录逐项一致。 |

同时重新执行 Q03 界面验收。14 个前端正常流程、13 个连续事件、Go 存储、go vet、Windows GUI 及压缩包校验通过。未新增边界单元用例。

[Q04 Windows 验收](https://github.com/tppioneer/Argus/actions/runs/50663934902)通过。Edge 独立检查恢复及回执，WebView2 与 SQLite 主流程生成 90 张截图。Windows 安装、升级、重开及卸载保留检查均通过。[0.6.0.6 安装与校验](21-windows-release.md)。
