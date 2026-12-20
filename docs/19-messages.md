# V0.5 模拟预研 · 聊天呈现和会话操作

## C01

参考 C01–C20、H01A、H02、26、P04。保留 Enter 发送、Shift + Enter 换行、输入法保护和底部输入框。普通回复以流式文本显示。发送「展示登录流程图和代码示例」可走通结构化样例。思考区只展示模拟执行者提供的简短工作摘要。代码使用已有消息内只读高亮和行号。工具调用保持可展开。图表给出同数据的表格，示例图片可原位放大，流程图可切换 Mermaid 文本。网页和 Markdown 引用点击后展示拟交给 Windows 的程序与目标，不打开内部标签。本期只模拟交接，不启动外部进程。设置里仅配置 HTTP(S) 与 Markdown。会话文件继续按修复轮次打开右侧只读页。

右侧悬浮按钮不占对话宽度。悬停、点击或键盘激活展开两个半圆区域，Esc 收起。切换 Agent 需要已接入另一执行者。提交动作仅生成当前会话中的模拟提示词。首次和 Ctrl + 左键打开配置，支持 git push、git mr、目标分支、可选同步。只显示变更总数。Agent 自拟提交信息。归属不明的改动默认不带入，在结果里解释，不弹出二次确认。保存的配置绑定项目、工作区分支和执行者。普通点击沿用上次配置，未决和运行时禁止提交。不执行任何 Git 动作。

新增 openWith 和 quickCommit。前者保存两个程序枚举，后者带 sessionId、previousTurnId 和可选配置，确认命令时再读取来源信息。两者沿用 SQLite 版本 2。只在用户主动请求时返回内置登录示例，界面绝不解析用户 HTML、执行脚本或向外发请求。主流程核对内容展示、首配、沿用、重配与草稿。

C01 已通过本地 Chromium 的代码、表格、流程源码、放大图片、打开程序预览与快捷提交演练。两次提示词均发往当前模拟会话，Ctrl + 单击回到已保存的目标分支，未发送的草稿保留。12 项前端主流程、13 个原契约事件、Go SQLite 保存恢复及 Windows 压缩包检查通过。结构化内容仅演示固定数据，流程图对应内置三步骤样例，未解析任意 Mermaid 源码。

[Windows 回归](https://github.com/tppioneer/Argus/actions/runs/50659229989)通过，生成 74 张截图。查看[代码](evidence/c01-windows/rich-code.png)、[流程](evidence/c01-windows/rich-flow.png)、[图片](evidence/c01-windows/rich-image.png)、[悬浮球](evidence/c01-windows/quick-wheel.png)、[提交设置](evidence/c01-windows/quick-config.png)及[提示词](evidence/c01-windows/quick-sent.png)。
