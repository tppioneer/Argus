# PA-11 · 项目助手 V4 验收记录

版本为 Windows x64 0.6.0.224。P1 至 P5 在同一工单内集成。以下为本地实际执行范围，远端构建请按本工单提交核对 [Actions](https://github.com/tppioneer/Argus/actions) 与[体验版附件](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.224)。

## 使用路径与证据

截图使用 Linux Chromium 1340 × 836 加载构建后的前端，测试桥接 Go Live 服务、临时 SQLite 和示例 Git 仓库。Codex CLI 0.179.0 运行本地 App Server，模型回答来自本地 Responses 回环服务。工作树内的改动和后续撤除由测试装置写入。图片展示交互与数据流，不能用于评价模型回答质量或证明 Windows 本机体验。

|阶段|实际操作和观察|运行截图|
|---|---|---|
|P1 只读|项目设置中选择助手，开启只读检索，查看范围，保留模型摘录选项关闭。|[设置](../../../docs/evidence/PA-11/01-settings.png)|
|P2 记忆|询问 SelectInstallation 的选择理由，查看命中、打开带行号的代码，固定位置并回到概况。|[来源](../../../docs/evidence/PA-11/05-evidence.png)|
|P3 复用|新建会话输入安装来源需求，出现一条提示。查看依据，加入草稿并保留原文。原会话发送由 Go 回环用例另验。|[输入提示](../../../docs/evidence/PA-11/08-reuse.png)|
|P4 并发|两段独立会话使用同一基线，各自修改同一处。手动核对，查看双方改动与基准行号。|[重叠](../../../docs/evidence/PA-11/03-overlap.png) · [对照](../../../docs/evidence/PA-11/04-diff.png)|
|P5 协调复核|选择一侧，确认发送。回环用例确认目标原线程增加一问一答，另一侧消息数保持不变。示例移去一边重叠改动，手动核对，二次采样后显示重叠已消除。|[确认目标](../../../docs/evidence/PA-11/11-guide.png) · [复核](../../../docs/evidence/PA-11/13-resolved.png)|

## 自动检查

- OpenSpec 严格校验、前端 npm ci 与 npm run verify，37 个主流程测试及 13 个连续事件契约回放。
- Go 全仓主流程 go test -mod=readonly -count=1 ./...，另指定 Codex 0.179.0 运行项目助手主流程。新增 TestAssistantLocalReferences、TestAssistantIndependentWorktrees、TestProjectAssistantCoordinateOriginalThread。
- Windows amd64 交叉构建与发布说明脚本。安装包、便携包、现场包和校验清单由 GitHub Actions 发布。

## 实机体验仍需区分的项目

- 在有共同创建基线的两段新建受管工作树中，使用实际模型并发工作时观察主动提醒，分别确认运行中引导与排队。此次端到端演示覆盖可直接发送的原会话，未使用外部模型或其他 Agent 实测这两种投递方式。
- 结合项目自己的问题评估历史召回准确性、查找耗时与误报率。本次没有测量工时收益。旧工作树、共享目录或观测范围外没有提醒，不能据此认定没有冲突。复核结束仍需独立构建、测试和合并。
- 读仓权限默认关闭。只在本机检索仍允许助手收到用户提问和会话摘要，摘要本身可能含代码。开启片段分享前应确认接收模型适合该项目。没有引入自动托管、向 Bot 转派或助手改仓操作。
