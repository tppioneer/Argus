# BOT-02 · 只读计划与版本确认

Windows x64 0.6.0.44 · [OpenSpec](../openspec/changes/bot-planning/design.md) · [交互依据](64-viewshot-v2-review.md)

UI-06 要求把用户来源、模型建议和执行许可分开，保留每次拆分与调整依据。

## 界面

每行输入一个标题，主控只读核对后返回分组、逐项验收点和依赖。可自然语言调整。确认页列出仓库、任务、来源规则、远端、显式目标和动作上限，当时默认只分析。当前 Codex 的授权上限默认修改与测试，详见[动作核对](83-delivery-scope.md)。

## 服务和数据

真实库 v7 以 bot_batches 记录单项目目标与单调修订，bot_revisions 留存每次快照。使用独立只读 Codex App Server 及 outputSchema 规划，来源引用采用从 1 起的行号，依赖只能指向更早的任务。计划与原生执行同事务登记。

## 验收路径

输入六条标题得到四项，调整为五项并复核本版。原单均有验收点，确认前没有执行者会话，迟到响应不能覆盖新版。确认仅记录权限上限，实际操作仍检查可用能力。

以真实 Codex CLI 0.179.0、本地 Responses 和 SQLite 完成两次只读规划，验证六条来源、四项合并、五项拆分和第五项依赖第四项。目标 release/next 的模拟输入只形成许可摘要，没有发起任何 Git 操作。分组质量需另用实际模型评估。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 9a44701daed6ac32cf275a8d83b4f197f3d7486b8f0d2b9e6cccd75540e95cfa。

## Windows 交付

[构建 e510d81](https://github.com/tppioneer/Argus/actions/runs/50832523110) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.44/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.44/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[bot-plan](evidence/bot-02/codex-bot-plan.png) · [bot-scope](evidence/bot-02/codex-bot-scope.png)。模型响应由本地测试服务提供。
