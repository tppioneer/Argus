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
