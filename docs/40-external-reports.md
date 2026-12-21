# Q17 · Bot 中的外来报告

> 历史 Mock 记录，保留当时的交互和验收结论。后续产品按[新版原型与冲突裁定](63-my-bot-architecture.md)和[版本计划](02-roadmap.md#release-gates)实施。

## 交互与范围

按 V0.2 的「外来同名报告先确认项目」补齐 [51](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/specs/51.json) 与 [51A](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/specs/51A.json)。继续使用模拟工作台。用户可将 Windows 复制的带双引号的 Markdown 路径与标题一起粘贴，每行一项。

1. 完整路径与当前可审报告唯一匹配时，显示来源会话，保留预览。输入时保留原始拼写。文件名只用于提示，不能决定关联。
2. 未关联的 Markdown 单独提示「外来报告」，如有同名报告，说明路径不同。明确告知没有读取文件，按路径线索新建只读分析，需确认新方案。下拉框要求单独选择该项的项目。默认项目与批量选择仅作用于问题标题。
3. 沿用「核对来源与项目」和统一 Dropdown，将原型里任务卡的选项目步骤提前到派发前，避免创建归属不明的临时会话。可取消勾选外来报告，先发其他项，保留草稿。任务列表注明外来报告在独立会话中分析。原会话授权不转移。

## 软件设计与数据

共用路径解析器，匹配时只对 Markdown 去除整行首尾的一对双引号，沿用大小写与分隔符归一规则。核对、从会话添加、Mock 的 relaySubmit 共用 sourceFor。已登记来源继续校验报告标识、所属项目、请求、版本与基线。独立分析仅提交 source 与 projectId，通过现有调度创建会话、产生独立 analysisTurnId 和新报告。新任务的决定仍由新会话处理。

沿用 ArgusPort v1 与 SQLite v3，任务行从来源及独立分析轮次派生说明。未发草稿仅在当前窗口保留。不解析文件内容，不读写用户目录或启动 Agent。真实文件选择、读取和授权范围核实在真实接入阶段验收。

## 验收设计

在两个样例项目中生成报告，核对带引号的原路径与同名外来路径，并先派发已知报告。再给外来报告指定项目，检查独立会话、新报告、待确认状态和两条原会话记录。检查标题批量选择与小窗口可操作性。浏览器和 Windows WebView2 分列证据，单元测试只跑已有主流程。

## 本地核对

- 独立 Chromium 预览共两组。报告流程用两条带引号的原始路径和一条外来路径[一起核对](evidence/q17-browser/bot-external-source.png)，预览和派发已知报告后，草稿保留未勾选的完整路径。重开后重新粘贴，默认项目为 Nova API，外来报告仍需[自行选择项目](evidence/q17-browser/bot-external-project.png)。指定 Orbit Web 后产生[独立任务](evidence/q17-browser/bot-external-session.png)和新方案，原会话内容一致。另一组核对普通标题的批量分发和恢复。仅使用临时浏览器存储。
- 全新安装依赖后通过 18 项前端主流程、13 个连续事件回放、Go SQLite 主流程、go vet 及冻结设计归属检查。Windows x64 便携包通过架构、GUI 子系统、图标、清单、压缩包完整性与 SHA-256 校验。摘要为 `38a02a5114253419c43fca7b925a9df2b7747522702a15ff3610bfa57ea5e155`。

## Windows 实拍与冻结原型

[Windows 运行 50691664135](https://github.com/tppioneer/Argus/actions/runs/50691664135)通过。[WebView2 截图包](https://github.com/tppioneer/Argus/actions/runs/50691664135/artifacts/17392783008)共 140 张，已下载核对摘要。原型中附件在消息内展示并由任务卡追问。当前 Mock 在分发前统一核对，显示用户输入的路径，不提供实际文件选择或读取。

| design-v0.0.1 | Windows 0.6.0.16 |
| --- | --- |
| ![51 外部报告](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/51-relay-external.png?raw=true) | ![两份原报告和同名外来报告](evidence/q17-windows/bot-external-source.png) |
| ![51A 选择项目](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/51A-report-project.png?raw=true) | ![指定 Orbit Web](evidence/q17-windows/bot-external-project.png) |

- 1340 × 836 下两条原路径各自保留原项目，外来报告要求选择项目。暂不勾选后，原任务照常分发，未勾选的完整路径留在草稿。
- 重开后再次粘贴外来路径，在 1000 × 600 下单独选择项目和确认分发。选项、说明和操作完整可见。[任务回传](evidence/q17-windows/bot-external-session.png)显示 Orbit Web 的独立会话，底部输入区仍保留默认项目 Nova API。
- 通过 SQLite 快照核对新任务对应新分析轮次、新报告与待确认请求，没有修复结果，之前两个会话均保持原记录。该流程只验证路径线索和模拟调度。没有进行真实文件读取、输入法候选或多显示器验证。
