# T22 · V0.1.0-mock.4 交付核对

此版只验证模拟工作台。Windows 版使用 WebView2、Go 和 SQLite。Chromium 使用独立浏览器存储。报告路径、变更、验证和命令均来自同一套 Mock。没有接入 Codex、读取用户代码或运行示例命令。标准设置从首次打开起保持默认。单元测试只运行主流程。

## 当前验收结论

T01–T22 的 31 项 Mock 验收均已通过。29 项有仓库内的交互记录，剩余两项由产品负责人在本轮交付后反馈手动验证通过。

- **R12-A** 覆盖微软拼音候选确认与实体键盘长按回车。
- **R12-B** 覆盖 Windows 125% 与 150% 系统缩放及跨屏操作。

本次反馈未附设备参数、逐项测量值或截图。原有 CI 的 96 DPI 与合成输入记录单独保留。此结论只覆盖模拟工作台，真实 Agent 接入仍暂缓。下方表格保留 T22 交付时的原始状态。文末汇总了此前各轮补验。

## 复现

1. 从 main 的本次提交取全新工作区。执行 `npm --prefix frontend ci`，再执行 `npm --prefix frontend run verify`。仓库带有冻结标签时另运行 `npm --prefix frontend run reference:check`。
2. 根目录运行 `go test -mod=readonly -count=1 ./...` 和 `go vet -mod=readonly ./...`。用 `pwsh -NoProfile -File scripts/windows/package.ps1 -UseExistingFrontend` 生成压缩包和 SHA-256。
3. Chromium 预览可指定环境变量 ARGUS_CHROMIUM 为本机 Chromium 可执行文件位置，或使用 Playwright 自带浏览器。执行 `npm --prefix frontend run verify:preview`，开发服务器只监听本机，截屏在 build/preview-screens。
4. [Windows 工作流](https://github.com/tppioneer/Argus/actions/workflows/contracts.yml) 使用独立验收宿主，依次启动九次。每次正常关闭并重新读取同一临时用户目录。WebView2 截图保存在 Argus-Windows-captures。正式便携包不启用调试端口。前端与 Windows 使用[同一组操作](../frontend/scripts/desktop-journey.mjs)。

## 31 条核对记录

表中「已走通」只对应本轮实际演练的常规操作。「部分」将演练过的操作和其余待核对内容分列。「静态」只有实现层面的证据。未演练的条件不计为通过。行号对应[需求原文](01-requirements.md)，证据名称对应截图或源文件。

| 编号 | 状态 | 证据与尚未覆盖的范围 |
| --- | --- | --- |
| R01-A | 已走通 | scan、connect、home。发现后显式接入，确认一次进入工作台。 |
| R01-B | 静态 | Setup 及 Mock 的 Agent 状态。未注入安装或登录失败。 |
| R02-A | 已走通 | picker、project-menu。Orbit、Nova、Orbit 后保留两行，列表首位为 Orbit，候选同名目录显示完整路径。 |
| R02-B | 静态 | useNavigation 只在成功后更换项目。未切换失效目录。 |
| R03-A | 已走通 | thread、stream、project、reopened。同名会话按项目恢复，原问题仍在。 |
| R03-B | 部分 | empty、project。列表从本地快照筛选，没有发起异步远端列表请求。 |
| R04-A | 已走通 | draft、model-light、project。切换未发送草稿和重新进入新建表单，选择固定模型后发送。 |
| R04-B | 部分 | dark、reopened 核对原模型。未模拟运行中的模型下架。 |
| R04-C | 静态 | useNavigation 分开记录创建回执与发送。未注入首发失败。 |
| R05-A | 已走通 | stream、thread、answered。三段只读回复与工具详情，完成后结束运行态。 |
| R05-B | 部分 | stopped、stream。停止和主动重试已走通，未人为投递迟到分片。 |
| R05-C | 静态 | Thread 和 Mock 的 failRun。未注入分析中断。 |
| R06-A | 已走通 | choice、answered、restored-answer。选择后仍等待，确认后关联原请求并保留一份答案。 |
| R06-B | 部分 | compact-question、compact-inbox。返回恢复草稿、焦点和选区 3–7，未量化长文阅读锚点。 |
| R06-C | 部分 | inbox、handled。共用一份决定和历史，未构造过期请求。 |
| R07-A | 已走通 | command-denied、restored-denial。暂缓再拒绝，保留三处变更与未运行原因。 |
| R07-B | 部分 | command-approved。单次允许后保存原请求，未模拟目录替换或重复确认。 |
| R08-A | 已走通 | report-card、report-preview。核对来源、版本、基线、文件和模拟路径，变更数为零。仅选中路径。 |
| R08-B | 静态 | Report 对路径不可用单独提示。未注入报告或路径失败。 |
| R09-A | 已走通 | proposal-declined、approve-v2-inbox。拒绝后无修复、无待批，重新生成 v2 并单独批准。 |
| R09-B | 部分 | repair-authorization。原线程一次修复，等待命令。未重放重复批准。 |
| R09-C | 静态 | review 与 mock 校验修订、版本、基线与文件范围。未注入变化。 |
| R10-A | 部分 | result-diff、result-test、restored-denial。通过和未运行分别核对。失败文案仅核对映射。 |
| R10-B | 部分 | result-tsx、code-ps1、code-ts。三种语言、连续行号、只读区、返回草稿。短样例未量化长差异滚动。 |
| R10-C | 静态 | fileIn 在当次修复中按唯一路径定位。未提供只有路径的入口。 |
| R11-A | 静态 | sync 按序号、会话、轮次和消息归并，缺口取快照。未人为断开流。 |
| R11-B | 部分 | inbox、reopened、restored-answer。两条待答，先处理一条再重启，核对原请求与其他会话。未在两条同时挂起时关闭。 |
| R11-C | 部分 | approve-v1、repair-authorization、result-diff。已核对正常关闭恢复，未模拟回执途中中断。 |
| R12-A | 部分 | compose、queued。Shift + Enter 换行、Enter 发送。实体中文输入法和长按未实测。 |
| R12-B | 部分 | 1000 × 600、1080 × 720、1280 × 720、1340 × 836 客户区分别取样，未更改 Windows 系统 DPI。 |
| R12-C | 部分 | 键盘接入、选择、答题、拒绝与 Esc 回跳。部分操作使用鼠标，未作全程仅键盘认证。 |

## T22 当次验收结论

交付范围为可试用的模拟主流程。不能凭这份记录宣布所有条件已验证。模型调用、实际仓库只读约束、真实线程和进程恢复仍在后续里程碑。下一阶段保留独立进程方案作为协议参考，不向当前产品注入真实 Agent。

## 本次记录

- 逐条核对后，9 条已走通、14 条部分覆盖、8 条只有代码核对。校验脚本按需求顺序比对 31 个编号，不能以表格齐全代替实测。
- 干净目录依赖安装、严格 TypeScript、7 项主流程、13 事件契约回放、Go SQLite 与 go vet 通过。冻结标签 159 个画面的归属及 39 个参考标注通过静态核对。此项不代表逐像素一致。
- Chromium 在全新存储中完成九次打开，生成 46 张截图。先后核对报告、两种决定、三种代码语言和重开结果。实际 Windows 记录依照工作流的独立运行。
- 源码导出目录没有 .git 元数据。资源工具和依赖声明生成统一禁用 Go 的 VCS 嵌入，避免误查外层仓库。Windows x64 便携包核对 GUI 子系统、图标、清单、哈希和压缩包内容，未签名。

### Windows T22

[Windows 运行 50656279704](https://github.com/tppioneer/Argus/actions/runs/50656279704) 通过。下载的 46 张 WebView2 截图中抽查了[报告预览](evidence/t22-windows/report-preview.png)、[命令许可](evidence/t22-windows/repair-authorization.png)、[TSX 只读代码](evidence/t22-windows/result-tsx.png)与[重开后的拒绝记录](evidence/t22-windows/restored-denial.png)。仅在关闭报告对话框后编辑消息。

## T22 后的补验

保留上表作为 T22 的历史记录。[Q01](23-continuity.md) 补齐 R06-B 阅读位置与 R11-B 双请求重启。按相同标准累计 11 项走通、12 项部分、8 项静态。其他后续实拍按各自文档记录。

[Q02](24-source-references.md) 在 Windows 补齐 R10-B 和 R10-C。[Q03](25-recovery.md) 使用独立 Chromium 与完整工作台补充 R01-B、R02-B、R04-B、R04-C、R05-C、R08-B、R10-A。以上按 Mock 用户流程计算，综合浏览器和 Windows 两种证据，累计 20 项走通、9 项部分、2 项仅静态核对。仍需补充异步列表、迟到分片、旧决定及多次回执、断线重建、实体输入法和显示缩放。所有外部服务仍待真实集成。

[Q04](26-reconciliation.md) 在独立浏览器模拟服务补验 R05-B、R06-C、R07-B、R09-B、R09-C、R11-A、R11-C。累计 27 项有 Mock 交互证据，4 项仅部分核对，为 R03-B、R12-A、R12-B、R12-C。此计数不代表正式版已通过，Windows 与外部服务证据仍要分别记录。

[Q05](27-display.md) 补齐本地快照的 R03-B 和 R12-C 的文字状态。按当前 Mock 范围，累计 29 项具备完整交互证据。R12-A 和 R12-B 已有仿真记录，实体中文输入法和 Windows 系统 DPI 仍待实测。将来如采用独立异步项目列表，还需按真实接口复核 R03-B 的乱序到达和失败重试。

[Q12 原生尺寸](35-native-display.md)在 Windows CI 上核实 100% 缩放下三个真实 WebView2 窗口尺寸及四个页面，另核对组合输入协议在原生宿主中只发送一次。小窗存在悬浮球与选项行右缘叠放。R12-A 和 R12-B 仍为部分验收，累计完整 29 项。未取得系统 125% 和 150% 实测或中文输入法候选证据。

[Q13](36-wheel-clearance.md)在 0.6.0.13 修复了小窗悬浮球遮挡单选行的问题。100% 系统缩放下复查三个尺寸，提问和审批界面收起的悬浮球均位于卡片以外。Mock 范围保持 29 项完整、2 项部分，实体输入法及其余系统缩放仍未验收。

[Q14](37-device-check.md)在 Windows 确认了离线工具对原版客户端的启动、窗口测量与独立临时数据目录。WebView2 合成发送后，独立 SQLite 读数与页面一致。未取得新的实体输入法或高 DPI 设备证据，计数保持 29 项完整、2 项部分。

[Q34](57-device-release.md) 把 Windows 离线检查工具更新到当前便携程序。0.6.0.32 主程序在 Windows 上完成 100% 的三个尺寸测量，独立验收宿主覆盖 4 页共 12 组。实体操作和高倍率显示器未验收，保持 29 项完整、2 项部分。
