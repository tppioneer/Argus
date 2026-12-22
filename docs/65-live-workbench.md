# LIVE-05 · 真实项目工作台

[实施设计](../openspec/changes/integrate-live-workbench/design.md) · [UI-01](64-viewshot-v2-review.md#逐项验收) · Windows x64 0.6.0.38

以 viewshot-v2 abe1d6d 的 06–09A 为准。两个来源共用窗口、面包屑、项目树布局、欢迎页、输入控件与主题。标题栏显式切换来源，Mock 与真实项目、消息和草稿独立。真实模式只展示已实现操作。首次可通过原生选择器打开本地目录，也可明确选择原有的本地对话目录。项目菜单显示路径，分支只读，未核实分支时不填默认值。设置中检查 Codex 安装和能力。新建保留草稿，发出有效消息后才创建会话。

## 宿主与数据

codex.db 从 v1 升级至 v2 前使用 SQLite VACUUM INTO 备份。迁移单事务建表并核对完整性。live_projects 按规范路径及目录身份复用 projectId，Windows 使用卷序列号和文件索引。旧会话仅匹配可核实目录，找不到目录的历史可读。新建及续接前核对绑定，已有会话不随项目选择改变。分支仅从项目内普通 .git/HEAD 读取，不执行 Git，不追随链接。

Snapshot 和 ReadEvents 返回 Projects、会话 ProjectID、消息及队列的 ExecutionID。ChooseDirectory 只接受原生选择结果。Dispatch 接受 ProjectID 和用户动作时生成的 ID，返回原会话 ID。传输异常先查 LookupOperation(ID)，不重发。新建、发送和排队分别建立 executions 记录，普通任务列为空。引导沿用本轮执行，队列提升关联到当前执行，独立排队记录保留去向。native_turns 连接执行、原生线程及轮次。所有映射与消息同事务写入。旧历史不合成执行结果。

## 验收路径

打开项目，查看设置，核对输入区和只读标记。发送、流式回复、入队、引导、停止与主动恢复分别核对。切到同项目新建，再切回，检查草稿、焦点、选区与滚动位置。重启仅查历史，主动恢复后续聊。Windows 双版本 CLI 使用本地 Responses 流，另列外部账号验证范围。

## 本地验证

32 项前端主流程、13 个契约事件、39 份首版参考、Go 主流程与静态检查通过。Linux 本机 Codex 0.179.0 使用独立测试目录及回环 Responses 服务，核对同轮引导、新轮排队、独立进程、SQLite 重开、主动续聊、中断及队列继续。浏览器使用界面测试数据验证两个草稿、选区、焦点和 200 px 阅读位置往返。上述检查没有调用外部付费模型。

## Windows · UI-01

[产品 e4a17a1](https://github.com/tppioneer/Argus/commit/e4a17a19625bf55a12d6465185eb297b1d176b6c) 已修复首次运行时 Windows 短目录名问题。通过 [0.172.0](https://github.com/tppioneer/Argus/actions/runs/50814946899/job/156822391001) 与 [0.179.0](https://github.com/tppioneer/Argus/actions/runs/50814946899/job/156822390752) 的原生会话主流程。[安装升级与重开](https://github.com/tppioneer/Argus/actions/runs/50814946899/job/156822390546)生成[安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.38/Argus-Setup-Windows-x64.zip)。选「使用 Codex」，打开本地项目或选「使用默认目录」。设置入口在左下角。

| [原型 09](https://github.com/tppioneer/Argus/blob/abe1d6dc958806c1889facd8651ba93fe02df9d7/design/screenshots/09-session.png) 对照 | Windows WebView2 158.0.4370.61 · 1024 × 720 · 100% |
| --- | --- |
| 新建与项目切换。只展示可用模式，默认目录没有 Git 分支 | [新建](evidence/live05/codex-start.png) · [项目管理](evidence/live05/codex-projects.png) |
| 运行时固定输入区，排队、引导以及重开后的主动续聊 | [流式回复](evidence/live05/codex-stream.png) · [恢复](evidence/live05/codex-resume.png) |
| 安装诊断与主题。强制配色通过 WebView2 媒体模拟检查原生滚动控件 | [设置](evidence/live05/codex-negotiated.png) · [深色](evidence/live05/codex-dark.png) · [强制配色](evidence/live05/codex-system.png) |

另用 Chromium 和前端测试数据检查 1000 × 600、1280 × 720、1340 × 836 浅深色布局，输入区可见。Windows 自动流程使用默认目录，没有代替用户选择个人仓库或登录商业账号。
