# I1 · Mock 工作台验收

以 [V0.0.1](06-baseline.md) 的 01、07A、09、20–22 和 C01 为准。恢复原工单顺序，T10–T22 只使用 Mock。Codex 协议用于核对事件归属与投递语义。用户打开客户端、选择演示目录、提交问题和恢复会话均不得访问外部模型或实际项目。

## T10 · 键盘和窗口

1. 用键盘激活「连接 Codex」、打开演示项目、新建，选择固定模型后发送。输入框保持在会话下方。模型菜单支持方向键、Enter 和 Esc。
2. 在 Orbit Web 选择选项但不确认。切换到 Nova API，发送、停止、重试。后台问题保持原选择和未决状态。回到 Orbit Web 写草稿，进入待处理确认 Nova 的问题。Esc 返回，焦点、文字和选区回到原输入框。
3. 在 1340 × 836 和 1080 × 720 检查输入框及待处理。宽窗口并列，窄窗口选中后进入详情，Tab 从返回列表按钮开始。返回列表时焦点回到来源行。窄窗口确认后回列表，避免直接打开下一条决定。
4. 会话中用空格选中单选，Enter 确认。Shift + Enter 只换行，运行时 Enter 排队，立即引导仅追加到本轮。实际输入法候选窗口和多显示器缩放需单列人工验收。

## T11 · 重启与原会话恢复

在独立的临时用户目录下用 WebView2 正常关闭并重开两次。保存模型、最近定位、侧栏、主题和待处理请求，不保存输入草稿或未确认的选项。重开后确认 Orbit Web 的原问题，核对 Nova 的回执与总数。停止带队列的分析，重启后确认仅在用户选择「继续队列」时提交队首。每次检查用户消息和答复数量。只在 Windows 宿主上将结果计作 SQLite 桌面恢复，浏览器预览仅验证前端交互。

### T10 · 0.1.0.5 记录

本地 Chromium 主流程通过，进入窄窗口详情时焦点落到「返回列表」，退回时定位原行，关闭后输入框选区仍为 3–7。工作台 1340 × 836 时输入框底边为 796 px，1080 × 720 时为 680 px。输入两行后高度从 92 px 增至 107 px，底边不变。前端、契约回放、Go SQLite、Windows PE 和压缩包校验通过。原生 WebView2 运行和 compact-question、compact-inbox 等截图见 [Windows 验收工作流](https://github.com/tppioneer/Argus/actions/workflows/contracts.yml) 中本提交的记录。

### T11 · 0.1.0.6 记录

[验收脚本](../frontend/scripts/windows-walkthrough.mjs) 通过 LocalData 读取 SQLite 检查点，对比关闭前与重开后的完整快照。确认后逐项核对原始会话、轮次、请求和修订号，其他会话应保持不变。第二次重开恢复暂停队列。新增截图为 restored-answer、queue-paused、restored-queue、queue-complete。

Chromium 预览在独立浏览器存储中跑完三次打开，两次重开后快照一致。继续队列后，队首仅显示一次，剩余队列为空，先前问题保留一份回执。Go SQLite 读写主流程、前端主流程、契约、Windows 构建和 ZIP 校验通过。Windows 原生记录以本提交的 Actions 结果为准。未自动操作系统输入法或物理显示器。

[Windows T10 原生运行](https://github.com/tppioneer/Argus/actions/runs/50653665039) 已通过。WebView2 实测两个窗口的输入框底边分别为 796 和 680 px，与本地记录一致。

[Windows T11 原生运行](https://github.com/tppioneer/Argus/actions/runs/50653883452) 已通过。三次打开桌面客户端，两次从同一个 SQLite 数据库重开，检查点比对、原请求确认和手动继续队列全部通过。
