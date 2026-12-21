# Q24 · 套餐额度暂停与交接

## 需求与界面

对照 [H01 套餐用尽](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/screenshots/H01-quota.png)、[H01A 悬浮球](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/screenshots/H01A-wheel.png) 和 [H01F 预览代码时切换 Agent](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/screenshots/H01F-source.png)。本期仅模拟来源会话收到的套餐反馈，不读取账号或真实额度。

- 当本轮模拟验证结束后收到套餐额度已用尽的反馈，保留已完成的结果。会话标题栏和项目会话行提示暂停，输入框上方说明原因及预计恢复时间。可以编辑草稿、查看代码、重新打开会话、切换到另一 Agent。发送、生成报告和快捷提交暂停。后台不抢焦点，不把额度提示列为需要用户批准的请求。
- 套餐通知属于该会话。沿用当前项目的其他会话与自动轮询，模型临时受限由已有 retryAt 处理，连接由原同步状态处理。暂停中的线程不列为已有接手目标。额度恢复后解除限制，已有草稿仍需手动发送，已交接的任务不自动重发。
- 保持普通悬浮球的安全间距。额度暂停时让悬浮球与提示同行，宽窗口下可同时查看右侧代码并切换 Agent。窄窗口的代码查看器覆盖对话，先关闭代码即可回到悬浮球。保留未接入另一 Agent 时的接入提示。
- 冻结原型的示例使用登录接入任务。模拟 Codex 独立会话首次发送「接入 GitHub 登录，保留 Google 登录，补齐授权回调测试。」并确认业务选择、生成报告、批准修复、允许本次验证，首次模拟验证完成后展示五分钟暂停。仅作可复现样例，仍使用既有登录测试数据。

## 数据和接口

沿用现有 Mock 事件与 SQLite v3，Session.planPausedUntil 为可选的 UTC 毫秒时间戳。只有模拟提供方设置，用户无需配置 QPS 或重试时间。保留 session.status 的轮次结果，视图可独立呈现套餐暂停。现有定时器选择模型限制与会话恢复的最近时间。到期在工作区串行更新中清除时间戳，原路保存并刷新，禁止自动发送或转发。单纯额度恢复不触发模型池重新分配。旧版无字段时保持原行为。

## 主流程验收

核对正常分析、批准与模拟验证后显示暂停。查看 TSX 时悬停菜单，核对入口和转盘位置、右栏及正文。保留草稿并交接，重开检查原记录。通过隔离的浏览器时钟检查恢复及手动发送。继续仅运行主流程单测。

## 本地验证

- npm ci 后重新构建。25 项前端主流程通过，连续 13 个契约事件回放一致。Go 与 SQLite 主流程、go vet、计划和冻结版 39 份参考校验通过。
- Chromium 独立存储下走通[小窗口](evidence/q24-browser/quota-compact.png)、[套餐提示](evidence/q24-browser/quota-paused.png)、[代码预览与悬浮球](evidence/q24-browser/quota-code.png)、[切换 Agent](evidence/q24-browser/quota-switch.png)与[重开来源](evidence/q24-browser/quota-reopened.png)。在该预览里通过受控时钟推进五分钟，核对到期后保留草稿，不追加消息，手动发送一次后[继续对话](evidence/q24-browser/quota-resumed.png)。
- Windows x64 便携包交叉构建通过，检查了 GUI 子系统、图标、清单、ZIP 和 SHA-256。以上不涉及真实账号、额度或 Git 操作。

## Windows 桌面复核

[2938628 的 Windows 回归](https://github.com/tppioneer/Argus/actions/runs/50714011475)通过安装、升级、重开及 WebView2 主流程。已核对[截图归档](https://github.com/tppioneer/Argus/actions/runs/50714011475/artifacts/17402252269)的 SHA-256（`8a6769600e90b5fb3dd0acfcfd5326a6a5b2b7f7ad6586b7537491b9ed1eb0d6`），175 张中本项取 5 张。安装包与便携包见[交付记录](21-windows-release.md)。

| 冻结设计 | Windows WebView2 · 模拟会话 |
| --- | --- |
| ![H01](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H01-quota.png?raw=true) | ![额度暂停](evidence/q24-windows/quota-paused.png) |
| ![H01F](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/H01F-source.png?raw=true) | ![查看代码与交接](evidence/q24-windows/quota-code.png) |

[1000 × 600 窗口](evidence/q24-windows/quota-compact.png)保留输入框和恢复提示。1340 × 836 同屏查看 TSX 并打开[切换 Agent](evidence/q24-windows/quota-switch.png)，接手方使用 OpenCode 模拟会话。交接后[重开来源会话](evidence/q24-windows/quota-reopened.png)，原结果和暂停提示仍可见。草稿只在当前窗口保留。画面采用模拟登录任务、当前分支和系统时间，保留 Mock 标记。到期恢复仅在 Chromium 用受控时钟验证。未测试真实服务、实体键盘或多屏缩放。

后续按 V0.4 继续核对独立会话归档和回收前的分支复核。
