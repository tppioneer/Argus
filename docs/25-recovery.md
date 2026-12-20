# Q03 · 连接、项目、分析和报告恢复

对应 R01-B、R02-B、R04-B/C、R05-C、R08-B、R10-A。先解决用户在常规操作中遇到失败后无法继续原任务的问题。沿用原页面和显示错误原因的区域，使用现有按钮样式与模拟标识。标准版不增加场景切换开关。

## 交互和契约

- 未安装与未登录时分别指出原因并提供重新检测。安装和登录由外部完成，模拟演练只改变样例的可用状态。失败后主动重新检测要清除之前的连接提示。
- 失效目录不改变正在查看的项目。草稿原先选中的模型不可用时不发起任务。重新选择有效模型后再显式发送。首发失败应继续使用已创建的原会话。
- 分析失败后点击「重试分析」重发本轮原问题。生成报告失败后点击「重试生成报告」只重试同一会话的报告生成。后者沿用旧答案，按当前基线重新生成报告，不再提一次旧问题。每次重试都要用户主动触发。失败的生成不产生可批准记录。已有报告始终独立可读。
- Session 增加可选 reportInterrupted 标识，在原报告生成中断时保存。下一次运行、新一轮报告或成功生成后清除。复用 generateReport 和 previousTurnId，无新增宿主绑定。获取路径失败只影响该提示。验证未通过要写明测试失败，保留变更和失败输出，不能显示测试通过。

## 独立界面演练

使用完整 React 工作台、同步器和 Mock 执行器，通过独立 Vite 页面在临时 Chromium 环境演练从检测到结果的用户路径。在页面外驱动连接状态、路径、模型和模拟运行，模拟失败由服务返回，用户通过界面继续。演练代码只放在 scripts 下，生产入口不导入，不为 Windows 客户端添加调试命令、设置项或全局对象。记录只计浏览器界面证据，不计为外部服务或 Windows 实机验证。单元测试仍只走顺序正常的成功操作。

## 浏览器复现

执行 `npm --prefix frontend run verify:recovery`。Windows 上用现有 Edge，其他平台可用 ARGUS_CHROMIUM 指向 Chromium。只监听本机，使用新建的临时浏览器环境。通过界面单击和输入，模拟服务按脚本呈现各阶段。程序未读取真实执行者、目录或系统剪贴板。关闭浏览器后演练数据不再保留。实拍位于 build/recovery-screens，独立于 WebView2 截图。

| 编号 | Chromium 界面记录 |
| --- | --- |
| R01-B | [未安装](evidence/q03-browser/agent-missing.png)、[待登录](evidence/q03-browser/agent-signed-out.png)、[连接失败](evidence/q03-browser/agent-retry.png)分别显示原因。重新检测后显式连接，没有自动发送。 |
| R02-B | 取消选择后再点[失效目录](evidence/q03-browser/project-unavailable.png)，仍停留在 Orbit，工作区仅一个项目。 |
| R04-B | [模型列表更新](evidence/q03-browser/model-refresh.png)时保留草稿，Enter 未创建会话，发送按钮禁用。重新选择 GPT-5.3-Codex，再次打开[仍显示选定模型](evidence/q03-browser/recovered.png)。 |
| R04-C | [明确未送达](evidence/q03-browser/send-again.png)时输入仍在，重新发送使用同一 ID，整个流程仅创建一次会话。 |
| R05-C | [分析中断](evidence/q03-browser/analysis-again.png)后保留文本和原因，点击重试前发送次数不变。 |
| R08-B | [报告中断](evidence/q03-browser/report-again.png)时没有报告和待批准项，点击重试生成后只出现一版报告。[路径不可用时](evidence/q03-browser/report-path.png)原报告仍可读，界面未显示复制成功。 |
| R10-A | [取消登录用例失败](evidence/q03-browser/verification-failed.png)显示测试失败，记录绑定原报告及当前差异。结合 T22 的通过、拒绝记录覆盖三种结果。 |

本次检查在真实前端和独立 Mock 服务之间进行。用浏览器存储重读后，工作区与重开前逐项一致，没有发送新命令。此条不能证明 Windows 客户端或真实外部服务的异常恢复。

0.6.0.5 交付前完成 14 项普通单元主流程、13 个事件回放、Go 存储、go vet、Windows GUI 资源和便携包校验。生成资源不含独立恢复页面或其模拟服务脚本。

[58d4686 的 Windows CI](https://github.com/tppioneer/Argus/actions/runs/50663198933) 完成，Edge 独立恢复和原生 WebView2 主流程分别执行。原生流程不改变执行者配置。
