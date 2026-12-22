# AG-09 · 跨执行者共用文件、命令和交付审批

Windows x64 0.6.0.69 · [OpenSpec](../openspec/changes/agent-proposals/design.md) · [交互依据](64-viewshot-v2-review.md)

仅提供建议的执行者也应能参与受控修改。不能将一段回复或 CLI 退出当作测试通过。

## 界面

在已建立的 OpenCode ACP 与 DSH 会话可选查阅或提交修改建议。核对具体差异、命令后分别执行。只读通道保留原有范围。

## 服务和数据

宿主把指定文件和验收条件作为单次输入，校验结构化回复。工作树、授权摘要、验证程序、Git 预检和回执仍归 Argus。变更和提交说明都在原会话请求。

## 验收路径

在临时仓库同时完成两项授权变更，核对原基线、各自工作树和命令回执。只有通过验证的改动进入交付。未取得有效结构或授权不写入，原生执行者不自行执行命令。

## 开放范围

| 执行者 | 输入 | 变更与命令 |
| --- | --- | --- |
| Codex | 原有只读项目和结构化输出 | 原有宿主确认链 |
| OpenCode ACP、DSH | 当前文件副本与验收要求 | JSON 建议，宿主逐次审批，授权后分别写入和测试 |
| OpenCode run、ZCode | 文本 | 只分析 |
| Antigravity | 文本或经许可的副本 | 只分析，终端命令关闭 |

TestParallelProposals 在一个临时 Git 仓库的同一提交上用两个真实 CLI 分别处理 sum.js。两个模型服务都由本地固定响应提供。分别批准写入和测试后，两个独立分支得到不同内容，各通过一次 Node 测试，主目录保持原状。仅选 OpenCode 分支由原会话生成提交说明并真正提交，DSH 分支 HEAD 未动。另有 TestTaskWorkspace 验证中断后原工作树关联。

## Windows 回归修复

AG-04 引入动态目标后，Windows 流水线中只有 Codex 时没有接手目标，原交接摘要随之消失。仍保留无目标的只读 HandoffPreview 供用户查看。选择具体程序后才使用 HandoffFor，确认按钮始终要求有效目标与摘要。保留原交互断言。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 1bc9bc58fc27c80d1fb075c782a114da4588dca8f23a1e288e8c739e8adfba77。

## Windows 交付

[构建 772bc4c](https://github.com/tppioneer/Argus/actions/runs/50855998562) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.69/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.69/Argus-Setup-Windows-x64.zip.sha256)
