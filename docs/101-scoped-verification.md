# ISSUE-11 · 任务分项验证与批次集成

Windows x64 0.6.0.74 · [OpenSpec](../openspec/changes/scoped-verification/design.md) · [交互依据](64-viewshot-v2-review.md)

#11 的五个修复从同一失败基线并行出发。每个工作树都只带自己的改动，单独运行全量测试会把其余四项误报成本次失败。

## 界面

在 Node.js 任务命令卡可选全量或输入测试名称片段。后者一次确认运行基线全量、任务相关测试和本树全量。分别展示命令、范围、退出码和失败名称。Bot 可明确勾选至少两项，同意在独立临时目录集成并执行全量。不会自动提交或推送。

## 服务和数据

固定本机 Node 与参数，名称按字面量匹配。使用同一提交的临时检出做基线与三方合并，逐项复核会话、回执、文件、权限与批次版本。相关用例通过且仅余基线失败时进入待集成。冲突保留原分支。集成通过仅可另行手动确认交付，保留单项原始记录及批次证据。沿用 SQLite JSON，不迁移。

## 验收路径

五个已知问题分别在五棵工作树修复，其中两项修改同一文件的不同函数，分项运行后选中五项集成并重启。可逐项查看基线与当前失败、相关测试结果和集成全量回执。主目录与任务分支未被集成操作写入，集成不扩大交付授权

## 实现与证据

选择“相关测试与基线对照”并输入测试名中的一段文字。三次测试共享原命令的两分钟预算，各保留前 32 KiB 输出。依据 TAP 用例名称及出现次数比较，不判定根因。输出缺少完整统计、测试数减少或未命中时不放行。临时副本不复制未跟踪的依赖，需项目本身可运行。Go 与 Python 沿用原有全量命令。

`TestFiveTaskIntegration` 实际创建 Git 仓库和五棵工作树，每项相关测试 1/1，单树全量均保留 4 个既有失败、退出码 1。两处订单函数在同一文件，独立副本合并后全量 5/5。重新打开 SQLite 后核对五份修改、回执、手动交付范围和主目录。该主流程使用固定补丁，本机 Node、Git 和 SQLite，不调用线上模型。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 e41d2102d8482aa4a86dd5d2d3ea7f361444a6f0a4ae584dbfc8ea809900f12d。

## Windows 交付

[构建 114d69c](https://github.com/tppioneer/Argus/actions/runs/50867322327) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.74/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.74/Argus-Setup-Windows-x64.zip.sha256)

Windows 的 [Go 测试记录](https://github.com/tppioneer/Argus/actions/runs/50867322327/job/157004723276)显示五任务集成通过。另在 Chromium 使用模拟宿主核对输入测试名、命令确认、勾选两个任务并提交准确 ID。后者仅覆盖组件操作，不作为真实模型实测。
