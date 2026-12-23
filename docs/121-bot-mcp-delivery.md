# 我的 Bot · 内置 MCP 工程记录

沿用 [R1–R6](63-my-bot-architecture.md#bot-mcp) 和 [A16–A24](../openspec/changes/add-bot-mcp-orchestration/specs/bot-mcp-orchestration/spec.md)。以下版本的截图由该次提交的 Windows WebView2 验收生成，发布成功后链接生效。响应服务在本机返回固定的模型事件，CLI、MCP HTTP、Wails、SQLite 和任务调度运行真实实现。自然语言泛化、线上模型及企业环境仍需 GA-03 实测。没有使用用户账号或外部业务 MCP。

## BV5-10 · A16

主控讨论回合启动专属回环端点。按回合验证 Host、短期凭据、连接状态、来源端口及完整工具名和输入模式。用户注册项在启动线程前逐个禁用，同名服务直接停止。仅对本轮内置服务允许工具请求，账号、用户文件与普通线程策略不变。工具运行必须命中活跃会话及项目绑定。查询只交付项目、执行者、任务与回执投影。活动记录保留工具和耗时，不携带参数和凭据。

原生验证使用 Codex 0.172.0 和 0.179.0。关闭主控图片工具、目标工具、插件、终端与多代理，两者支持 MCP 命名空间。主控只连接 Argus，资源枚举没有外部来源。受控服务先发 list_agents，看到 workerIds 后再继续流式正文。Windows 用同一请求检查已返回标识与首段。版本号不作安装限制。

[0.6.0.124](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.124) · [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.124/Windows.png)

## BV5-11 · A17、A18

主控根据上下文选择 create_tasks 或 get_task_status。前者按当前输入、上一批材料或已有计划核对来源，只有审批服务保存的事实才能显示待派发卡，后者从同项目与 Bot 取任务及回执，跨对话只记引用。计划卡跟随当前输入，用户可以定位当前分工。现有文字启动路径留到 BV5-12 统一切换。主流程覆盖六单拆合、方案修订、进度引用和待答查询。

[0.6.0.125](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.125) · [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.125/Windows.png)

## BV5-12 · A19、A20

撤下自由文本意图正则。dispatch_tasks 只接受本轮输入引用、原话、批次修订和当前勾选集合，执行者与暂缓项取自发送时的选择。文字和按钮均调用已有审批、调度和执行回执路径。新建多项方案等待确认，明确单项只读可在当前回合请求独立执行。实测主流程由受控模型对「就照选好的去查」返回工具调用，三项得到独立回执，一项保持暂缓。Windows 演练使用「照刚刚那份安排去查吧」。同义表达的在线泛化待 GA-03。

[0.6.0.126](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.126) · [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.126/Windows.png)

## BV5-13 · A21

continue_task 只接收当前消息引用和已有批次、修订、任务、执行、子会话绑定。复用 FollowBotTask 的同范围关联与原线程接收校验，不复写用户消息。request_approval 允许引用原业务决定，或为尚未启动的已批准任务登记待答，其他权限只引导用户到原生确认卡。Windows 演练在首轮回执后补充第二页复现条件，核对真实工具回执和原任务关联。

[0.6.0.127](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.127) · [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.127/Windows.png)

## BV5-14 · A22、A23 事件部分

实际库从 v12 增量到 v13，沿用 GA-02 快照。bot_watches 按批次修订保存每个条件的处理水位，bot_wakes 在同一结算事务登记结果集或决定。wait_for_tasks 当场回查并立即返回订阅号，主控回合结束释放进程。同一对话按到达顺序处理用户输入，工程调度器独立补位。事件由提交后的宿主消费，切页不停止。启动时在途项只核对。此步先交付事实投影，智能解释在 BV5-15 开启。

[0.6.0.128](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.128) · [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.128/Windows.png)

## BV5-15 · A23、A24

结果集合满足后，宿主先落事实卡，再按来源对话串行领取一个只读主控回合。只开放本次任务、执行和结果绑定的 get_task_result，抽取限长文本并过滤代码块、常见凭据行和本机路径。结构化意见区分事实、推断、验证缺口和建议，宿主重新匹配结果后将引用回填原卡，可打开来源会话。未定稿时保留回执，重启不重发。真实 CLI 连接本机受控响应，核对三项子执行、延后一组、两处来源与单卡总结，未使用在线模型。

[0.6.0.129](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.129) · [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.129/Windows.png)

## BV5-16 · A01–A24 · Windows 联验与 GA-03 移交

Windows 同一受控服务对两张五项分工卡分别执行按钮和口语派发，核对三份回执、两项暂缓和三条子会话来源。独立导出超时请求用同一回合的 create_tasks 真实响应构造 dispatch_tasks。回执与主控意见各自保留来源，兼容 .129 已有引用。Go 主流程从 v12 带草稿与讨论升级，核对单份快照，重开 v13 仅恢复一份已定稿的来源总结。

[0.6.0.130](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.130) · [运行图](https://github.com/tppioneer/Argus/releases/download/v0.6.0.130/Windows.png)

### 核对范围与复验入口

| 场景 | 验收路径 | 证据边界 |
| --- | --- | --- |
| A01–A04、A15 | 新话题索引旧批次、讨论首段、分工修订、续接、重开 | Windows WebView2 的 bot-progress、bot-stream、bot-proposal、bot-follow、bot-reopen。跨话题保留任务身份 |
| A05–A08 | 扩大范围转核对、共用业务问题、等待追问、收齐恢复 | 待处理中心确认同一请求。bot-live-progress 在两项尚未交回时查询。Go 重开核对唯一总结 |
| A09–A10 | 沿用独立修改范围与部分交付，不把上次授权带给新任务 | [原分项记录](119-bot-v5-acceptance.md)，本轮复用本地仓库及模拟企业 MR，不代表真实企业交付 |
| A11–A14 | 角色隔离、并发补位、执行者和回执身份 | 真 CLI 和适配器主流程，Mock 核对选择和恢复。未使用用户的五款在线账号 |
| A16–A18 | 回环 MCP 协商、流式讨论、跨话题查询、真实分工卡 | 两版 Codex 进程。受控服务按预设话语产生工具调用，仅测试夹具知道演示语句 |
| A19–A21 | 派发同样的三项、独立排查、给原任务补复现材料 | Windows 的 bot-selected-button、bot-selected-text、bot-independent、bot-follow。只读委派和正式交付分开 |
| A22–A24 | 等待、订阅、唤醒、汇总、重开 | bot-waiting、bot-live-progress、bot-summary。核对活动记录、执行身份和引用，不评判在线模型结论 |

以上场景文件在各版 Actions 的 Argus-Codex-conversation-0.179.0 和 0.172.0 产物中，文件名前加 codex-，扩展名为 .png。每版主要运行图及原型对照随 Release 保存。Mock 与真实版沿用 V5 视觉规范，MCP 运行证据取自真实客户端。

### GA-03 现场项

1. 以本人已登录的 Windows Codex 新建项目 Bot，先讨论再用未出现在演练中的说法调整和派发。核对主控主动选择工具、歧义时澄清、流式首段和实际用量。宿主校验语句来源和绑定，语义判断仍由模型承担。
2. 执行期间追问并另加独立任务，等待原任务回执。核对不抢焦点、原授权不扩大、同一业务问题只需处理一次、旧任务补材料确实进入原线程。核对实际模型等待释放及汇总费用。
3. 用有相似症状、不同根因的真实问题复核引用、推断和验证缺口。对照来源子会话，确认修改和分支交付仍需相应范围。企业 MR、外部服务与完整真实账号体验单列现场验证。正式版仍待产品负责人确认。

### BV5-16 验收脚本复核

首轮 Windows 联验在单项派发前中断。受控 Responses 服务将 create_tasks 的回执固定当成文本块数组。用两版原生 CLI 分别核对普通内容与结构化回执后，脚本兼容分块及带耗时前缀的字符串，继续读取真实 batchId、revision 和已选任务。保留全部派发与结果断言。首轮未发布 .130，版本与工单不变。
