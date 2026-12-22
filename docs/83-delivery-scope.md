# V0.5-交付核对 · 按动作核对自动交付范围

Windows x64 0.6.0.56 · [OpenSpec](../openspec/changes/delivery-scope/design.md) · [交互依据](64-viewshot-v2-review.md)

复核 UI-06、UI-12、UI-24 与 Bot 架构的决定和交付章节。用户需要看清 origin 对应的仓库，还需要区分只提交、推送同名分支与创建 MR 的授权上限。

## 界面

Codex 计划默认到修改与测试，逐文件、逐命令仍须授权。仅分析、自动仅提交、自动推送同名分支和自动至 MR 独立可选。确认前逐项展示来源、分支、实际仓库和脱敏目标。OpenCode 保持只读。

## 服务和数据

宿主返回本地仓库 HEAD、推送地址摘要与脱敏地址。绑定计划修订、基线、任务和动作。只提交不访问远端。自动推送限定任务同名分支，MR 合入分支手工填写。写入后只有验证通过的原授权项可自动进入对应动作。

## 验收路径

用临时 Git origin 核对授权，六条来源修订至五项，执行验证后推送任务分支、取得本地企业命令替身回执，保留其他独立事项的只读状态。回执与提交身份可核对。Windows 展示实际 origin，逐分支不扩选，不自动合并。外部业务 MR 仍待现场核对。

## 实现与复验

本次在[12 项交付和联验记录](82-task-integration.md)上收紧自动执行范围。默认的「修改与测试」仅允许进入受控修改流程，文件方案和测试命令仍需各自确认。不会自动推送，也不会从原批次给追加的独立项授权。仅关联材料的补充说明与验收点一同传入后续修改请求。自动动作只有在下列条件同时满足时执行。

- 当前会话、工作树、任务分支、已验证的改动、授权时的 HEAD 和 origin 仍一致。原批次中已经验证的其他分支不随当前项提交。旧版没有记录授权基线的批次使用手动核对。
- 仅提交止于本机。自动推送逐项使用 origin 同名分支。创建 MR 另需显式指定合入目标。手动交付仍从空选和仅提交开始，按项核对后执行。每个阶段单独保存回执。
- 远端地址读取本地 Git 配置，无需连接远端。标准 URL 展示时去掉用户信息、查询和片段。交付时核对原地址摘要。

主流程使用真实 Codex App Server、回环响应服务和本机 Git 裸仓库。从六条问题修订计划、补充与新增共八条来源，选择其中的上传任务。批准修改时宿主创建工作树，用户单独批准 node --test。测试通过后在任务会话生成说明，执行 commit、push，再用 git ls-remote 核对远端分支哈希。测试仓库为 git mr 设置了本地命令替身，只验证命令约定与回执，不调用企业接口，不创建真实 MR。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 143f47fca4bbc5e3837e013fd53a9e5fb9c10aa2a9afba3d21e21c4a89ba1505。

## Windows 交付

[构建 321ca68](https://github.com/tppioneer/Argus/actions/runs/50840200060) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.56/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.56/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[我的 Bot](evidence/v0.5-交付核对/codex-bot-home.png) · [授权范围](evidence/v0.5-交付核对/codex-bot-scope.png) · [计划与依赖](evidence/v0.5-交付核对/codex-bot-plan.png) · [执行汇总](evidence/v0.5-交付核对/codex-bot-results.png) · [快捷提交](evidence/v0.5-交付核对/codex-git-preview.png) · [切换 Agent](evidence/v0.5-交付核对/codex-transfer.png) · [代码预览](evidence/v0.5-交付核对/codex-code.png) · [归档](evidence/v0.5-交付核对/codex-archive.png) · [专注设置](evidence/v0.5-交付核对/codex-focus-settings.png)。模型响应由本地测试服务提供。


## 验证环境

[Codex CLI 0.172.0](https://github.com/tppioneer/Argus/actions/runs/50840200060/job/156910055674) 和 [0.179.0](https://github.com/tppioneer/Argus/actions/runs/50840200060/job/156910055703) 两个 Codex CLI 版本均已完成临时仓库中的服务主流程和 WebView2 交互。确认页核对默认上限、切换 MR、展示本地 origin 与合入目标。快捷提交仅保存配置后检查原草稿。安装包来自对应源码提交的 Windows 安装、升级与重开步骤。运行环境为 Windows 10/11 x64 与 WebView2，安装程序未签名。

OpenCode 只读交接、续聊和子任务回传使用 Linux 环境的原生 CLI 与本地兼容服务验证。未在 Windows 上连接真实商业模型或企业环境。详见[运行范围](82-task-integration.md#实测范围)。

![自动交付确认窗口](evidence/v0.5-交付核对/codex-bot-scope.png)

![任务与来源会话](evidence/v0.5-交付核对/codex-bot-results.png)
