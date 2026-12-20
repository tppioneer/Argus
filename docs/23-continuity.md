# Q01 · 多会话阅读和输入连续性

对照设计 20、21、22、23，补充 T10、T11 和 T21 的验收。保持原布局、底部输入和待处理入口。用户在 Orbit Web 阅读上文、选中一段草稿，去 Nova API 提问再切回。回到 Orbit 时保留展开的工具详情、阅读位置、草稿选区及方向。后台问题只更新待处理计数，不能替用户跳到最新或夺走焦点。进入待处理后按 Esc 仍可继续编辑。

## 软件与界面设计

沿用原来按会话保存的阅读位置。额外记录当前窗口中的选区起止、方向、输入框滚动量及展开的工具消息 ID。挂载输入框并计算高度后恢复选区，不主动聚焦。提交清空后无需再保存旧选区。退出窗口即丢弃，与窗口级草稿同寿命。未确认的选择也不持久化。保持 ArgusPort、宿主绑定、SQLite 结构不变。

## 桌面验收

在独立的临时用户目录中执行一条正常操作路线，用真实界面选择两个示例项目。首次关闭前保留两个待答请求。重开时逐一比对两个来源及完整检查点。确认一条后，另一条原样保留。再次重开核对原会话、答案和未决数量。通过键盘操作项目、输入、答题、批准分析方案，再单独拒绝模拟命令，验证状态为未运行。只读取当前临时用户的检查点，不注入协议事件或修改存储。

浏览器执行 npm --prefix frontend run verify:preview -- --continuity。Windows 在现有 WebView2 验收宿主中运行 node scripts/windows-walkthrough.mjs --continuity。两者各自创建临时环境。键盘路线不等同于物理中文输入法实测。

## 本地记录

0.6.0.3 在独立 Chromium 环境走完 3 次打开。首次切换后及后台提问后，阅读区保持 65 px，选区由 16 反向选到 11。打开待处理后 Esc 返回同一输入框。首次重开有两个原请求，答复 Orbit 后 Nova 原会话数据完全一致。第二次重开有一个原请求，通过 Tab 展开 Nova，原问题获得一份答案并在后续拒绝验证时显示未运行。系统输入法、真实 Agent 均不在这条路线中。

13 项前端主流程、13 个契约事件、Go 本地存储、go vet 及便携版 Windows x64 构建检查通过。原生窗口记录以对应提交的 Windows Actions 结果为准。

## Windows 原生验收

[35dd3d3 的 Windows CI](https://github.com/tppioneer/Argus/actions/runs/50661774062)已通过。原有 79 张加上本轮 5 张实拍，共 84 张。两次重启、消息归属、请求数量以及选区方向均在 WebView2 与真实 SQLite 上核对。所有项目、任务和验证仍为 Mock。

| 核对项 | 结果 | 证据 |
| --- | --- | --- |
| R06-B | 已走通 | [阅读上文](evidence/q01-windows/q01-reading.png)，切换后和后台提问时均为 65 px，反向选区 11–16。打开[两条待处理](evidence/q01-windows/q01-both.png)再 Esc 回到原输入框。 |
| R11-B | 已走通 | [两个请求重开](evidence/q01-windows/q01-reopened.png)与关窗前完整快照一致。答完 Orbit，[只剩 Nova](evidence/q01-windows/q01-one-left.png)。再次重开后核对完整快照，答完 Nova，两个原会话各收到一份答案。 |
| R12-C | 部分 | 通过 Tab 到达控件，Enter 选项目和提问，Space 选择，确认后另行批准和[拒绝模拟命令](evidence/q01-windows/q01-keyboard-denied.png)。验证显示未运行。未关闭系统颜色验证所有失败状态。 |

[原始便携程序](https://github.com/tppioneer/Argus/raw/35dd3d3b654701ea1526071cad0960075b5fb35f/releases/Argus-Windows-x64.zip)与[当次安装器产物](https://github.com/tppioneer/Argus/actions/runs/50661774062/artifacts/17380058823)分别通过 SHA-256 核对。安装器产物由 GitHub Actions 按仓库保留期管理。
