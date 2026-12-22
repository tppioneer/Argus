# LIVE-07 · 单文件修改和测试许可

[OpenSpec](../openspec/changes/controlled-edits/design.md) · Windows 0.6.0.40 · [UI-03 与 UI-04](64-viewshot-v2-review.md#逐项验收)

## 从分析到修改

普通对话仍可直接分析消息中的信息，不会自行读取仓库。需要实际改动时，在真实工作台打开可信项目，在输入区点「修改文件」，填写项目相对路径，点「选择文件」。此时只记录意图。发送时宿主会读取该源文件，将全文和要求交给当前模型，保留本地记录。请核对项目与路径，不要发送敏感内容。可再次点文件名改回「仅分析」。

1. Codex 进程仍运行在只读模式，使用原生 turn/start 的 outputSchema 生成修改说明、验证建议和新文件内容。协议能力不足时保留文本对话。
2. 在「查看差异」对照原文和新内容。放大、标记已查看均不授予修改权限。补充调整要求时，只能发送调整或清空要求。修订在原执行、原线程开启新轮次，旧决定失效。
3. 「开始修复」只允许当前版本替换选定文件。Go 核对目录身份、分支、文件内容和授权，使用同目录临时文件替换后回读。不会自动暂存或提交。拒绝后可以再次选择文件并发起新要求。
4. 测试请求单独展示实际可执行文件、参数和目录。仅在可信项目选择「仅允许本次」。命令以当前用户身份运行，项目代码可能写文件、启动进程或联网。可稍后、拒绝或停止正在运行的测试。拒绝测试保留刚才批准的文件修改。

## 范围和证据

每次仅处理一个已有 UTF-8 源文件，输入及新内容各不超过 64 KiB。路径不能经过隐藏目录、链接或父级目录。命令取自宿主固定表，不接收模型返回的命令。在项目根目录，Go 使用 go test .，JavaScript、TypeScript 使用 node --test，Python 使用 python -m unittest discover。运行时长最多两分钟，保留前 32 KiB 输出。TS、JSX 等能否执行取决于本地 Node 环境及项目测试设置。程序缺失或拒绝运行会明确报告未运行。退出状态表示相应命令的结果，仍需核对执行了哪些测试。

不开放任意命令终端。测试输出在下方面板显示，输入区和差异区保持独立。原型与产品差异遵循 UI-03 的约定，文件差异没有批量撤销或 Git 提交入口。

## Windows 验收

[8ace38c](https://github.com/tppioneer/Argus/commit/8ace38c) 的 [0.172.0](https://github.com/tppioneer/Argus/actions/runs/50817786710/job/156832192063) 和 [0.179.0](https://github.com/tppioneer/Argus/actions/runs/50817786710/job/156832192021) 均在 Windows WebView2 通过。使用官方 CLI 和本地固定 Responses 服务，在临时项目写入真实文件并执行真实测试。[安装升级](https://github.com/tppioneer/Argus/actions/runs/50817786710/job/156832191337)与[安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.40/Argus-Setup-Windows-x64.zip)。

1. [修改要求](evidence/live07/codex-revision.png)后检查[放大差异](evidence/live07/codex-diff-wide.png)，只批准 [v2 方案](evidence/live07/codex-proposal.png)。核对 sum.js 中减法已改为加法。
2. 从待处理[授权一次 node --test](evidence/live07/codex-command.png)，核对[真实输出与退出码](evidence/live07/codex-verified.png)。图为 1024 × 720，另在本地 Chromium 检查 1000 × 600 下的确认区、侧栏和放大视图。
3. 本地 Go 主流程、前端验证、契约回放及 OpenSpec 通过。未使用付费服务，未验证任意仓库或任意终端命令。
