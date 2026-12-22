# MOCK-UI · V0.2 前的 Windows 体验

[下载 0.6.0.42 安装 ZIP](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.42/Argus-Setup-Windows-x64.zip) · [九页截图指南 PDF](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.42/Argus-Mock-UI.pdf) · [校验文件](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.42/Argus-Setup-Windows-x64.zip.sha256)

Windows 10/11 x64 需要 WebView2 Runtime。先退出旧版，解压 ZIP，运行 Argus-Setup-Windows-x64.exe，从开始菜单启动。程序未签名，请核对来源和 SHA-256 并遵循组织软件策略。安装包 SHA-256 为 `e9b57b2d19b20eb1b75f7e2f4bc92c3dfb50742769117d133d35cbf2d8cda1dc`。已有真实会话库升级到 v5，升级前会留存备份。详见[安装与恢复](21-windows-release.md)。

从默认工作区的标题栏点 **Mock 体验**。首次启动的接入页也有这个入口。处于真实对话时先点「返回 Mock」。进入后看见 Orbit Web 的「解决重复登录问题」。左侧「我的 Bot」打开小汐。点「退出体验」返回原工作区。

这是一组内存样例。无需登录，未接入用户代码、真实模型、Git 和企业服务。退出体验清空演练并恢复原来的外观和页面。请勿输入敏感数据。原有 Mock 工作区的旧 Bot 流程仅保留作历史演示。

## 建议体验顺序

1. 看推荐项是否保持空选。选「验证邮箱后关联已有账号」，收起并展开问题，在下面的输入框写草稿，选中几个字，再滚动到上方查看分析。点「待处理」并确认。回到原会话检查阅读位置、焦点、选区与草稿。「查看答复」可跳到回执。「重新选择」在示例内新建问题并回填旧选择。
2. 在设置切换明暗外观。回答后归档会话，从「已归档」恢复，核对原草稿。样例设置仅包含外观和模拟连接摘要。
3. 进「我的 Bot」，点「拆解 6 张问题单」。默认只修改与测试。发送目标，核对上下文后查看四项拆解。在底部发送「#1053 和 #1054 分开处理，其他按你的建议来」。搜索两单仍共用一项，订单分开且保留依赖。核对授权后确认拆分并派发。
4. 折叠面板，可以询问进度。输入「再帮我处理 #1056 和 #1057」，或点「追加两单」。#1056 引用 #1051，补入原上传任务。#1057 是独立任务，仅安排只读分析。点「推进演示」模拟释放一个名额。其他两项继续执行。确认两项订单规则，另行允许 #1057 修改与测试，然后点「完成验证」。
5. 在六条分支中仅勾选 `fix/orbit-1051`，输入目标 `release/next`。点任务名查看差异与验证。保持「仅提交」，核对并确认。返回任务，再点「交付预览 → 重新选择分支」。检查仍只选中这一条、级别不变、同一步骤不会重复。主动改为「提交并创建 MR」，核对只剩推送、创建 MR 两步。其余五条仍未交付。
6. 点「重新体验」，再选六单样例，改选「自动创建 MR」。调整为五项后手工输入目标分支。确认前逐项查看仓库、任务、来源分支、远端、目标和允许的最高动作。重复追加与验证。只有初始授权的五项生成模拟 MR，均待人工合并。#1057 仍未交付。

## 验收依据和后续归属

[OpenSpec](../openspec/changes/mock-ui-review/design.md) · [交互核对表](64-viewshot-v2-review.md) · [可复跑的客户端操作](../frontend/scripts/mock-review.mjs)

| 范围 | 本轮核对 | 后续责任 |
| --- | --- | --- |
| UI-02 | 首次无预选、推荐仅标注、跨待处理保留草稿和选择 | LIVE-06 原生决定已有独立证据 |
| UI-06 | 默认仅验证，自动交付目标无默认值，五项范围显式确认 | BOT-02 真实规划，GIT-02 真实交付 |
| UI-12 | 八单六项，只读补位与修改授权分开，独立任务无原批次交付权 | BOT-03、BOT-04、SCH-02 |
| UI-24 | 逐条选择和回执，返回不扩选、不提级、不重做已完成步骤 | GIT-02 |
| 设置、归档 | 体验内外观切换、归档和恢复 | 正式设置、历史与回收按原里程碑 |

仅演练固定问法、状态和样例分支。没有实现通用语言解析、实际调度、工作树、任务存储或 Git 交付。本轮不核销正式 Bot 工单。浏览器已核对 1000 × 600、1024 × 720、1366 × 836。验收使用当前安装版对应的客户端资源，不复用历史截图。

**用户已明确确认体验通过。** 后续按 BOT-01 至 GIT-02 推进。

## Windows 客户端验收通过

[构建 0526443](https://github.com/tppioneer/Argus/commit/0526443ca99561e9e274e1e014c1d3350abea3a0) · [安装、升级与重开](https://github.com/tppioneer/Argus/actions/runs/50821212770/job/156843965430) · [Windows 会话组 A](https://github.com/tppioneer/Argus/actions/runs/50821212770/job/156843964201) · [Windows 会话组 B](https://github.com/tppioneer/Argus/actions/runs/50821212770/job/156843964730)

两组在各自真实会话验证之后，新开独立的 Windows WebView2 验收宿主，使用相同前端资源完成下表操作。进入演练之前和退出之后，本地响应服务请求数均为 8，没有新增模型请求。安装程序使用生产宿主，安装升级验证与交互实拍分别执行。下列图片来自 B 组 1024 × 720 客户区。

| 验收步骤 | 实拍 | 结果 |
| --- | --- | --- |
| 普通会话 | [问题](evidence/mock-ui/codex-mock-question.png) · [待处理](evidence/mock-ui/codex-mock-inbox.png) · [回到草稿](evidence/mock-ui/codex-mock-answer.png) | 推荐未选，确认前后选择、滚动位置、焦点与草稿符合预期 |
| 配置与历史 | [深色设置](evidence/mock-ui/codex-mock-settings.png) · [归档](evidence/mock-ui/codex-mock-archive.png) | 切换外观，归档并恢复草稿 |
| 最新计划 | [目标](evidence/mock-ui/codex-mock-goal.png) · [五项](evidence/mock-ui/codex-mock-plan.png) · [自动授权](evidence/mock-ui/codex-mock-automatic.png) | 六单从四项调整到五项，手工给出目标后方可确认自动交付 |
| 执行中追加 | [补位](evidence/mock-ui/codex-mock-added.png) · [独立许可](evidence/mock-ui/codex-mock-separate.png) | #1056 补入，#1057 只读分析，修改与验证需单独许可 |
| 逐条交付 | [上传差异](evidence/mock-ui/codex-mock-diff.png) · [重开](evidence/mock-ui/codex-mock-partial.png) · [剩余步骤](evidence/mock-ui/codex-mock-next.png) | 仅一条选中，级别保持仅提交，主动提高级别后跳过已完成的提交 |
| 自动交付 | [分支回执](evidence/mock-ui/codex-mock-receipt.png) | 初始五条待人工检视，新增独立分支未交付 |

本地 32 项前端主流程、13 个契约回放事件、39 份冻结参考、10 个 OpenSpec、Go 主流程与 vet 均通过。安装包和便携包的独立校验值见[交付记录](21-windows-release.md)。

第 4、6 步的布局修订与复验见 [Issue #2](84-mock-task-actions.md)。体验版 0.6.0.42 与原实拍作为历史记录保留。
