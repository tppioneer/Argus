# ISSUE-02 · 修复 Mock 追加任务后操作行被截断

Windows x64 0.6.0.57 · [OpenSpec](../openspec/changes/mock-task-actions/design.md) · [交互依据](64-viewshot-v2-review.md)

[Issue #2](https://github.com/tppioneer/Argus/issues/2) 与 [MOCK-UI 第 4、6 步](69-mock-ui.md) 涉及同一演练。新增两单后，六行任务和底部操作共用滚动区，按钮被输入区上沿截断。自动点击会先滚动按钮，原记录未发现遮挡。

## 界面

小汐并行执行时将操作行放在输入区上方，与状态提示和输入框按顺序排列。任务列表独立滚动，折叠、展开或追加后无需滚动即可暂停、处理决定和推进。

## 服务和数据

只调整 React 演练组件与局部样式，保留原有权限、决定计数和交付逻辑。正式 Bot、接口、数据表与真实 Agent 均不变。

## 验收路径

在 1340 × 836 按手动交付和自动创建 MR 两条路径确认五项计划，三项并行时用消息或按钮追加 #1056、#1057，在第六项排队时先检查可点击性，再滚动到最后一项。三项操作完整显示且可点击，任务列表不会覆盖操作行、状态提示或输入框。保留折叠和展开后的可用性。

## 主流程验证

在修复前的 0.6.0.56 前端复现了问题。1340 × 836 的 Chromium 视口中，任务滚动区底边约为 666 px，操作按钮从约 655 px 延伸到 689 px。34 px 高的按钮只露出约 11 px。移出滚动区后，操作行约为 629–663 px，提示从约 671 px 开始，输入框从 700 px 开始。两种交付方式均可直接操作。

[演练脚本](../frontend/scripts/mock-review.mjs)在手动路径通过消息追加，在自动路径通过「追加两单」按钮追加。两次都先核对排队状态及各按钮上、中、下三个位置的点击目标，再实际暂停、恢复、折叠、展开、推进演示和处理决定。用 1000 × 600 视口将清单滚到最下方，核对 #1057 整行可见及底部各区位置不变。两条路径继续验证原有交付结果。

### Chromium 同尺寸对照

手动路径输入两张追加单，#1057 排队中。以下使用相同的 1340 × 836 视口，均未向下滚动。

| 0.6.0.56 | 0.6.0.57 |
| --- | --- |
| ![操作行被裁切](evidence/issue-02/before.png) | ![三个按钮全部露出](evidence/issue-02/after.png) |

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 9a2841c6bad62d77bad44d0ab7d88d6ce32895597a8b6b52101816b34bf27a8c。

## Windows 交付

[构建 44473fd](https://github.com/tppioneer/Argus/actions/runs/50845420887) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.57/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.57/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[手动交付 · 1340 × 836](evidence/issue-02/codex-mock-queued-manual.png) · [自动创建 MR · 1340 × 836](evidence/issue-02/codex-mock-queued-mr.png) · [滚动到最后一项 · 1000 × 600](evidence/issue-02/codex-mock-queued-scroll.png)。两种演练均使用内存样例，不执行 Git 或访问外部服务。


[Windows 运行 1](https://github.com/tppioneer/Argus/actions/runs/50845420887/job/156928258861) 和 [Windows 运行 2](https://github.com/tppioneer/Argus/actions/runs/50845420887/job/156928258875) 均通过了 WebView2 演练。窗口内容视口由测试脚本设置。下图为追加后未滚动、尚未推进演示的状态。

![Windows 排队时的操作行](evidence/issue-02/codex-mock-queued-manual.png)
