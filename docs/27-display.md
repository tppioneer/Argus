# Q05 · 窗口缩放与中文输入验收

本轮仅补充交互证据，不改变客户端二进制或版本。对照 R03-B、R12-A/B/C。复用 Q04 的浏览器验收页，在临时环境中使用两个项目、一条真实键盘操作路线和模拟运行。每张截图均含 Mock 标识。

- 项目 A 发起分析之后切到项目 B，A 的回复及问题随后抵达。B 仍为空。断开并重新获取快照后仍在 B，原问题只能回到 A 处理。当前列表来自完整快照，不单独请求远程目录。
- 输入法通过 Chromium 合成文本接口模拟组合态与提交，Shift+Enter 在同一条消息里换行，长按 Enter 只产生一条用户消息。单列物理 Windows 输入法的验收差异。
- 在 CSS 客户区 1000 × 600、1280 × 720 分别按 100% 取样，在 1340 × 836 按 100%、125%、150% 取样。项目、对话、待处理、审批四个画面逐个核对设备比例、Mock 标识、主要按钮边界及可点位置。设备倍率通过浏览器仿真，不改变 Windows 系统设置。
- 浏览器强制色模式下，待处理、失败和未运行均保留文字。前序 Q01 已在原生 WebView2 演练键盘导航及拒绝命令，Q05 补充不靠颜色区分状态的证据。

## 复现和结果

在安装前端依赖后，在 frontend 目录运行 `npm run verify:recovery -- --display`。Windows 默认使用 Edge。Linux 可用 ARGUS_CHROMIUM 指向 Chromium。独立验收页在本机临时端口运行，所有事件都在隔离环境中生成。输出在 build/display-screens，Windows 工作流归档为 Argus-Browser-display。

| 场景 | Chromium 结果 | 证据范围 |
| --- | --- | --- |
| R03-B | Orbit 的四步事件到达时仍在 Nova。断开后提供重新连接入口，重连后 Nova 列表仍为空，能新建会话。切回 Orbit 可处理提问。 | [恢复后](evidence/q05-browser/project-restored.png)。仅覆盖当前的本地快照机制。 |
| R12-A | 模拟中文组合期间回车未新建会话。提交后插入换行，连续按下 Enter 再松开，最终只有一条两行消息。 | Chromium 输入协议，未在 Windows 桌面调用微软拼音。 |
| R12-B | 四种页面各五组，共 20 组。关键按钮和输入框在客户区内，中心点未被覆盖，Mock 标记可见，PNG 尺寸与倍率相符。 | [坐标和尺寸](evidence/q05-browser/display.json)、[小窗审批](evidence/q05-browser/approval-1000x600-100.png)、[125% 待处理](evidence/q05-browser/inbox-1340x836-125.png)、[150% 对话](evidence/q05-browser/conversation-1340x836-150.png)。系统 DPI 待实测。 |
| R12-C | 强制色下[待处理](evidence/q05-browser/forced-waiting.png)、[失败](evidence/q05-browser/forced-failed.png)和[未运行](evidence/q05-browser/forced-not-run.png)均保留明确文字。 | 结合 [Q01 原生键盘路线](23-continuity.md)分项验收。 |

14 项前端主流程、13 个事件回放、Go 存储主流程、go vet 和 Windows 构建通过。重新构建的便携程序及声明文件与 [Q04 发布包](21-windows-release.md)逐字节一致。Q05 只增加验收材料，沿用同一套 0.6.0.6 客户端。

[Q05 Windows 工作流](https://github.com/tppioneer/Argus/actions/runs/50664642042)通过。Edge 完成 20 组浏览器倍率检查、文字状态和输入组合演练，WebView2 桌面与安装升级主流程分别通过。两份 ZIP 通过重新拉取远端 main 逐字节复核。
