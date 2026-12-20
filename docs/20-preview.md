# V1.0 交互预研 · 模拟版

M01 覆盖 07、08、11、35–38、40、41。沿用已有 Windows 工作台和 SQLite v2。此处的版本指交互范围，尚未接入真实进程，不是正式 V1.0。

## 搜索与项目

左栏搜索入口跨项目按项目名、会话标题、消息或报告路径筛选。显示项目与执行者。选中后定位原会话，归档保持只读，历史先预览。用户可创建一个模拟项目并在项目页修改显示名，不创建真实目录、不运行 Git。目录选择器合并预置与已保存的模拟项目，保留原 ID。

## 我的 Bot

默认小汐保持可用。在当前 Bot 工具栏切换或新建。创建只需名称和已接入的宿主。高级选项可分别录入宿主和子 Agent 的 MCP 选择与提示词。不连接 MCP，提示词以本地配置保存，不发送。每个 Bot 单独保存首页示例、历史批次。示例可在首页直接编辑，点击只填充输入。消息草稿按 Bot 分开，仅保存在当前窗口。运行中的子任务不受切换影响。历史进度查询只统计当前 Bot，执行资源、已关联报告与待处理仍在工作台统一管理。

## 契约与验收

新增 projectName、createBot、chooseBot、saveExamples。relaySubmit 携带可选 botId，旧批次默认属于小汐。保存的 settings、工作区与实体引用仍由同一 Go 服务管理。Bot 切换不启动新的 Agent，不消费草稿。验收包括跨项目回跳、模拟项目创建、自建 Bot、修改示例、切换返回和关闭重启。

在 Chromium 独立演练中完成新项目、搜索、自建 Bot 和示例编辑。Windows 完整回归首次运行时项目页新增改名按钮，旧脚本无法唯一定位新建按钮。M02 改为按「新建会话」的可访问名称操作。后续以整套 Windows 运行记录为准。

[M02 Windows 完整演练](https://github.com/tppioneer/Argus/actions/runs/50660104033)已通过，覆盖 M01 原有客户端交互和修正后的项目页定位。核对[跨项目搜索](evidence/m02-windows/search.png)、[自建 Bot](evidence/m02-windows/create-bot.png)、[示例编辑](evidence/m02-windows/bot-example.png)、[示例填入](evidence/m02-windows/custom-home.png)和[重启后切换](evidence/m02-windows/bots-restored.png)。本次在临时用户目录进行 19 次窗口启动，共留存 79 张原生截图。
