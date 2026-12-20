# Q12 · Windows 客户区与输入验收

依据 [R12-A、R12-B](01-requirements.md) 和 [07A 基线](06-baseline.md)，补充 [Q05 浏览器仿真](27-display.md)尚未测到的 Windows 宿主行为。仅增加验收工具。复用 [0.6.0.12 安装版与便携版](21-windows-release.md)，不改变生产宿主、数据库和 Agent 行为。

## 实验设计

1. 在临时 Windows CI 桌面上启动独立的 WebView2 验收宿主。只操作本次启动的进程和临时用户目录。记录系统版本、WebView2 版本、已加载输入语言标识、显示器数量和可用工作区。不改变系统 DPI、输入语言、主题或用户设备。
2. 由 Windows API 读取宿主的实际 DPI，按实际倍率换算物理像素。使用 SetWindowPos 调整宿主外框，以 GetClientRect 核对真实客户区。记录外框是否完全处于显示器工作区。工作区容纳不下的尺寸单列为 skipped，不计作已验证。可容纳的尺寸若实测不符则停止验收。
3. 在项目、对话、待处理、方案审批四处检查窗口。100% 测三种客户区；实际倍率为 125% 或 150% 时测 1340 × 836。保持实际缩放，不使用页面缩放或浏览器视口覆盖。核实 WebView2 像素比、CSS 客户区、PNG 尺寸和关键控件矩形、中心点命中。画面仅来自 Argus WebView2。
4. 在同一宿主使用浏览器组合输入协议输入“登录”，提交组合后核对会话数为零。Shift + Enter 换行，再输入“检查账号关联”，发送和重复按键后检查 SQLite 只有一条两行用户消息，无排队项。此步骤使用合成输入，不等同于微软拼音候选窗口实测。
5. 记录缺失的物理设备或显示倍率，不替代未完成的人工验收。仅做正常界面演练，不新增单元用例。保持标准版默认配置。

## 执行入口与证据

Windows 工作流编译验收宿主后，通过 scripts/windows/desktop-journey.ps1 从 frontend 运行 `node scripts/windows-walkthrough.mjs --native-display`。只在独立 CI 桌面启用。输出单独归档为 Argus-Native-display，包含 JSON 记录和 PNG。该代码不进入生产安装包。开发工作区可用 PowerShell 检查脚本语法，实际调用只在 Windows 上进行。

## 首次原生测量与调整

[eb042ee 的首次运行](https://github.com/tppioneer/Argus/actions/runs/50678595736)在 96 DPI 的 1024 × 720 工作区申请 1340 × 836 时，系统实际返回 1044 × 789。窗口超出了可用区域，验收按尺寸不符停止。系统版本 10.0.26100.0，WebView2 158.0.4370.61。只检测到一种加载的输入语言 0409。

仅在 GitHub 托管的一次性 Windows 运行器上，包装脚本查询现有显示模式。如工作区过小，选择能够容纳目标窗口且通过 CDS_TEST 的系统支持模式，临时调整分辨率，结束时在 finally 恢复原分辨率。跳过自托管机器。全程不写注册表或更改 DPI。没有可用模式时按实际工作区记录支持项，未支持项单列。每个画面必须至少有一组原生测量。

[第二次测量](https://github.com/tppioneer/Argus/actions/runs/50679038096)已将运行器的 1024 × 768 桌面临时调整至 1440 × 900，工作区 1440 × 852，结束后恢复。发现直接将 GetClientRect 等同于网页尺寸会造成 1 个物理像素的偏差。项目锁定的 Wails v3.1.0 在 webview_window_windows.go 的 WM_NCCALCSIZE 分支为防止无边框窗口闪烁，将原生客户区底边延伸 1 像素，同时设置 WebView 底边内距 1 像素。验收记录保存原始 win32Client、实测 paddingBottom 和扣除内距的 physical。分别核对原生窗口矩形、可见内容、WebView2 逻辑尺寸和截图物理尺寸，仍要求目标内容区精确匹配。

## Windows 实测与限制

[cc7eff7 原生测量](https://github.com/tppioneer/Argus/actions/runs/50679527100)使用 [0.6.0.12 的应用代码](https://github.com/tppioneer/Argus/commit/5b28d3d69f304436b7e60c137867ef006823d4ba)。[15 张截图与原始记录](https://github.com/tppioneer/Argus/actions/runs/50679527100/artifacts/17388260474)的归档 SHA-256 为 `1c629e90c916f33855ef6aeb75f2d6261085570a079e08361abc38102b0c62de`。下载后再次比对 PNG 文件头和[原生坐标数据](evidence/q12-windows/native.json)。

- Windows 10.0.26100.0，WebView2 158.0.4370.61，一台虚拟显示器，工作区 1440 × 852，窗口实测 96 DPI，网页 DPR 1。四个场景共 12 次测量，零跳过。39 个控件样本均在页面内，中心点可命中。以 1340 × 836 为例，原始客户区 1340 × 837，底部内距 1，网页和图片均为 1340 × 836。
- [组合提交](evidence/q12-windows/ime-committed.png)时会话数为 0。[换行](evidence/q12-windows/ime-two-lines.png)并重复送入 Enter 按下事件后，[发送](evidence/q12-windows/ime-sent.png)只产生一条两行用户消息，队列为 0。仅加载输入语言 0409，组合输入使用 CDP。仍需微软拼音候选与真实键盘验证。
- [小窗对话](evidence/q12-windows/conversation-1000x600-100.png)中悬浮球覆盖选项行右侧一部分。文字、单选框和确认按钮中心仍可访问。此发现单独修复并补测悬浮球与交互范围是否重叠。
- 其余系统缩放和跨屏操作没有实测。浏览器 125% 和 150% 记录独立归档在 Q05。

| 内容区 | 项目 | 对话 | 待处理 | 方案审批 |
| --- | --- | --- | --- | --- |
| 1000x600 | [项目](evidence/q12-windows/project-1000x600-100.png) | [对话](evidence/q12-windows/conversation-1000x600-100.png) | [待处理](evidence/q12-windows/inbox-1000x600-100.png) | [审批](evidence/q12-windows/approval-1000x600-100.png) |
| 1280x720 | [项目](evidence/q12-windows/project-1280x720-100.png) | [对话](evidence/q12-windows/conversation-1280x720-100.png) | [待处理](evidence/q12-windows/inbox-1280x720-100.png) | [审批](evidence/q12-windows/approval-1280x720-100.png) |
| 1340x836 | [项目](evidence/q12-windows/project-1340x836-100.png) | [对话](evidence/q12-windows/conversation-1340x836-100.png) | [待处理](evidence/q12-windows/inbox-1340x836-100.png) | [审批](evidence/q12-windows/approval-1340x836-100.png) |
