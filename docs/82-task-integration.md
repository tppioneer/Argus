# V0.5-复验 · 任务协作与交付复验

Windows x64 0.6.0.55 · [OpenSpec](../openspec/changes/task-integration/design.md) · [交互依据](64-viewshot-v2-review.md)

Windows 实拍中发现 Bot 名称误显示内部编号，主控按钮换行。联验 UI-05、UI-07、UI-10、UI-12、UI-17、UI-22 至 UI-24，覆盖 V0.4 引入第二执行者后的真实派发和分支交付。

## 界面

正确显示 Bot、子执行者和任务状态，保持按钮单行，允许 OpenCode 接手只读子任务。追加关联后在原工作上下文保留要求。展示逐分支交付回执与人工合并状态。

## 服务和数据

主控仍使用结构化 Codex 规划。OpenCode 使用独立只读执行通道并共享执行账本。只读子任务不提供写入授权。交付绑定当前仓库、分支、基线、已核对文件和明确范围。复查 Git 配置预览及保留草稿。

## 验收路径

按六单、补充关联单和新增独立单走到八单六任务，并在临时仓库按分支核对交付。新任务只读。关联补充保留。真实执行者回执可查询，归档后文件保留。无企业凭据时只记录可证明的本地主流程。

## 从安装到分支交付

1. 解压安装包，运行安装程序。启动后选择「使用 Codex」，在设置里检查已登录的本机 CLI，登记测试项目。Mock 体验保留在独立入口。
2. 打开「我的 Bot」，新建项目 Bot。按行粘贴问题单或选取 Markdown。先核对计划、拆合理由和依赖，再确认派发。OpenCode 须另行安装并配置 provider/model，仅承担只读文本。
3. 查看任务对应的独立会话。需要修改时核对文件和方案，单独确认测试。返回批次查看汇总。补充同一问题时显式选择关联，独立新增项从只读开始。
4. 核对已验证分支。手动交付默认空选和仅提交。核对仓库、目标分支、所选任务和动作后再发送。普通会话从悬浮球进入快捷提交，Ctrl 加左键重新配置。可选本地及 origin 跟踪分支或输入目标。保存配置保留聊天草稿。

## 工单交付记录

| 里程碑 | 工单设计和验证 | 源码与便携包 | Windows 文件版本 |
| --- | --- | --- | --- |
| V0.2 | [BOT-01 · 项目绑定与首页示例](70-project-bots.md) | [89cf219](https://github.com/tppioneer/Argus/commit/89cf2190736fddac180dccef47099d091e4e258b) | 0.6.0.43 |
| V0.2 | [BOT-02 · 只读计划与版本确认](71-bot-planning.md) | [e510d81](https://github.com/tppioneer/Argus/commit/e510d813854e17939d0c253c513640746fbb5f49) | 0.6.0.44 |
| V0.2 | [BOT-03 · 独立会话与执行回传](72-bot-dispatch.md) | [7501dcf](https://github.com/tppioneer/Argus/commit/7501dcfc771f85c2932337e01fe5d050bced36ab) | 0.6.0.45 |
| V0.2 | [BOT-04 · 业务决定与版本化授权](73-task-decisions.md) | [fdc8b09](https://github.com/tppioneer/Argus/commit/fdc8b0986c5dbebb6fe6f0d3b6257e08b38a4f40) | 0.6.0.46 |
| V0.3 | [SCH-01 · 模型轮询与共享并发](74-model-scheduling.md) | [799cf69](https://github.com/tppioneer/Argus/commit/799cf69a93fa966dfe8c672699cb468435ed42d4) | 0.6.0.47 |
| V0.3 | [SCH-02 · 任务工作树与重试](75-task-worktrees.md) | [d94b917](https://github.com/tppioneer/Argus/commit/d94b9177df1bd96a0595e3edeafa9e845f896e15) | 0.6.0.48，已替换 |
| V0.3 | [SCH-03 · 专注提醒与分组确认](76-focus-decisions.md) | [f0e165a](https://github.com/tppioneer/Argus/commit/f0e165ad92996ff3abb318ff3f53a42d9996d594) | 0.6.0.49，修订版 |
| V0.4 | [AG-01 · 第二执行者与本地历史](77-agent-history.md) | [d69dfa1](https://github.com/tppioneer/Argus/commit/d69dfa1992bb501398714d36fad0e5779fbcb2c0) | 0.6.0.50 |
| V0.4 | [AG-02 · 额度处理与会话交接](78-agent-handoff.md) | [265a278](https://github.com/tppioneer/Argus/commit/265a2781fb739fd2662ea2e501dec0ae4bb6c919) | 0.6.0.51 |
| V0.4 | [AG-03 · 归档与回收](79-archive-recovery.md) | [890b65d](https://github.com/tppioneer/Argus/commit/890b65d9384eba28a770b6f8e2acba3141386097) | 0.6.0.52 |
| V0.5 | [GIT-01 · 消息展示与统一设置](80-conversation-files.md) | [5419d9b](https://github.com/tppioneer/Argus/commit/5419d9b63f4f1b13912050456b5143e309ebef69) | 0.6.0.53 |
| V0.5 | [GIT-02 · 快捷提交与逐分支交付](81-git-delivery.md) | [a8ea45d](https://github.com/tppioneer/Argus/commit/a8ea45d8e52bce90a5a3b39d21cd1087f23ee038) | 0.6.0.54 |

0.6.0.48 和初版 0.6.0.49 在 Windows 打开 Bot 时出现渲染错误，修订版 f0e165a 已修复。历史版本仅用于追溯。后续已补齐[分级自动交付与目标核对](83-delivery-scope.md)，请使用 0.6.0.56。

## 实测范围

- Codex App Server 和 OpenCode CLI 使用临时配置与本地模型响应服务。核对六条来源、关联补充和独立追加共八条来源六项任务，保留关联会话。OpenCode 文本子任务独立执行并回传结果。外部模型质量、生产账号配额和真实办公网络未参与。
- 宿主执行已核准的单文件修改与指定验证命令，逐项记录。工作树由临时项目实际创建。模型不会直接获得任意文件写入和命令执行权限。
- 在临时 Git 仓库和本地裸远端执行 fetch、rebase、commit、push。另一路径先仅提交，再沿用原提交推送，使用仓库级 git mr 替身返回测试链接。未创建企业 MR。企业命令暂按 git mr 加目标分支约定，需现场核对参数与回执。不会自动合并。
- 可选 MCP 仅保存引用。未连接业务工单服务。外部浏览器和 IDE 的启动依赖本机安装与用户点击。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 4168180982287d4ec432433a26c049732b2093cadb1df2b1e6f08bda15676bf9。

## Windows 交付

[构建 e8f2a00](https://github.com/tppioneer/Argus/actions/runs/50839602288) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.55/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.55/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[bot-plan](evidence/v0.5-复验/codex-bot-plan.png) · [git-preview](evidence/v0.5-复验/codex-git-preview.png) · [code](evidence/v0.5-复验/codex-code.png) · [transfer](evidence/v0.5-复验/codex-transfer.png) · [archive](evidence/v0.5-复验/codex-archive.png) · [focus-settings](evidence/v0.5-复验/codex-focus-settings.png)。模型响应由本地测试服务提供。
