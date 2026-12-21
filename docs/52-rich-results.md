# Q29 · 同一条回复中的工作摘要和结果

## 范围与操作

沿用 V0.5 的聊天富文本交付目标，核对冻结的 [C01–C10、C15、C16](https://github.com/tppioneer/Argus/tree/design-v0.0.1/design/specs)。保留已有登录示例和当前执行者。新示例在普通会话输入「首页打开有点慢，帮我优化首屏加载，对比一下改动前后的效果。」。模拟执行者仅返回预置样例，不读取项目、不执行命令。会话里展示的工具输出只代表模拟内容。

1. 稳定显示正文后允许展开 Agent 提供的简短工作摘要及四次工具记录。摘要、工具可独立开合。展开后保留当前阅读位置，避免自动滚动到底部。工具显示目标、耗时、调用参数与结果。代码文件只打开这条消息附带的源码。
2. 一个结果区提供图表、代码、图片、流程图四个选项。默认折线图展示七次优化前后 LCP 及 2.5 秒目标线，数据表和 CSV 从相同的秒数生成。代码显示 TSX 高亮、逻辑行号、换行和文件入口。图片按原比例显示 1440 × 640 的本地示例。流程图展示宽窄屏两个资源选择分支，可切换为对应的 Mermaid 文本。
3. 支持原地放大，图片可缩放与滚动，关闭恢复焦点。选择代码、参数或流程图文本后用 Ctrl+C 复制，应用不写剪贴板。CSV、示例 SVG 和 Mermaid 下载仅由用户点击发起，使用本地内容与固定文件名。保存落点和是否保存由宿主决定，界面不宣告已写入。
4. 继续问「用文字解释一下，为什么这次优化有效？」。回复区分标题、段落、有序列表、加粗、行内代码与引用。底部草稿保留。归档与当前会话使用同一正文及快照。窗口宽度不足时仅图形或代码内部滚动。

## 技术设计

Message.rich 保留旧值 login-example，增加结构化的首屏结果和解释。消息正文通过原有增量事件发送，完成后再显示结果。工具来源以同一条消息的附件索引绑定。图形由本地 SVG 和 React 绘制，Mermaid 文字只显示与下载，不加载外部渲染器。配图使用随应用提供的本地静态图，禁止原始 HTML 注入和远程图片。视图切换、展开、选取、折行、放大倍数为单条消息的临时状态。SQLite 仍保存 v3 快照。无需新增表或宿主调用。

## 验收设计

主流程用七次测量验证中位数、节省比例、CSV 和重开后的快照。Chromium 与 Windows WebView2 流程核对摘要、工具输出、同源附件、四个视图、放大关闭、正文解释、消息恢复和底部输入。分别记录真实宿主与模拟业务结果。

## 本地验证记录

- 29 项前端主流程通过，契约回放 13 个事件一致，Go 存储主流程、go vet 和 39 份冻结参考核对通过。便携包已检查 x64、GUI 子系统、清单、图标和 ZIP 完整性。
- Chromium 在独立预览存储恢复完整快照。七次预置数据的中位数为 3.20 秒和 1.84 秒，降幅 42.5%。检查 CSV 第三行测量值、SVG 的 1440 × 640 画布和 Mermaid 文本。下载仅在隔离浏览器验证。
- 核对[图表](evidence/q29-browser/results-chart.png)、[工作摘要](evidence/q29-browser/results-summary.png)、[工具详情](evidence/q29-browser/results-tools.png)、[放大图片](evidence/q29-browser/results-zoom.png)、[小窗代码](evidence/q29-browser/results-compact.png)。展开记录时此前会自动跟随到底部，现已验证展开前后触发按钮位置保持一致。右栏和代码选项显示同一条消息的九行源码，图片放大至 125% 后关闭，焦点和草稿保留。
- 与设计相比，保留当前工作台的执行者、消息状态、生成报告入口和悬浮球。示例封面为独立绘制的 SVG，山形、树木和字体与冻结配图有差异。当前仅显示预设首屏场景的两条资源路径，未实现任意 Mermaid 文本解析。不执行命令，不访问外部服务或用户项目。

## Windows 验收和原型对照

[c2985f9 的 Windows 回归](https://github.com/tppioneer/Argus/actions/runs/50736755565)通过。生产包在 Windows 上安装、升级和重开，交互另用 Wails 验收宿主与 WebView2 核对。完成展开工具记录、在代码栏查看同一片段、切换图表和七行数据、切换流程图和源码、放大图片至 125% 后关闭并返回焦点、发送解释请求、重开后核对 SQLite 快照及深色主题。桌面验收没有在 Windows 下载目录保存导出文件，没有使用实体输入法或多显示器。[发布文件和校验值](21-windows-release.md)对应 0.6.0.28，未签名。

[完整截图归档](https://github.com/tppioneer/Argus/actions/runs/50736755565/artifacts/17411217893)含 218 张 PNG，ZIP 的 SHA-256 为 `8fc72caf521f551f912e57240138b56bc86bebc05b56fc64da218cc6216cf92a`。下列左列引用冻结版原图，右列为对应的 1340 × 836 应用客户区。另见 [1000 × 600 小窗口](evidence/q29-windows/results-compact.png)。

| 冻结原型 | Windows WebView2 |
| --- | --- |
| ![C01](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C01-reply.png?raw=true) | ![折线图](evidence/q29-windows/results-chart.png) |
| ![C02](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C02-summary.png?raw=true) | ![思考摘要](evidence/q29-windows/results-summary.png) |
| ![C03](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C03-tools.png?raw=true) | ![工具调用](evidence/q29-windows/results-tools.png) |
| ![C04](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C04-code.png?raw=true) | ![TSX 源码](evidence/q29-windows/results-code.png) |
| ![C05](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C05-data.png?raw=true) | ![数据表](evidence/q29-windows/results-table.png) |
| ![C06](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C06-image.png?raw=true) | ![图片](evidence/q29-windows/results-image.png) |
| ![C07](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C07-zoom.png?raw=true) | ![图片放大](evidence/q29-windows/results-zoom.png) |
| ![C08](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C08-flow.png?raw=true) | ![流程图](evidence/q29-windows/results-flow.png) |
| ![C09](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C09-mermaid.png?raw=true) | ![Mermaid 源码](evidence/q29-windows/results-mermaid.png) |
| ![C10](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C10-prose.png?raw=true) | ![分层正文](evidence/q29-windows/results-prose.png) |
| ![C15](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C15-chart-dark.png?raw=true) | ![深色图表](evidence/q29-windows/results-dark.png) |
| ![C16](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C16-code-dark.png?raw=true) | ![深色代码](evidence/q29-windows/results-dark-code.png) |
