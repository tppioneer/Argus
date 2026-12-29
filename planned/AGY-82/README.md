# AGY-82 · Antigravity 普通会话中断

[原工单 #82](https://github.com/tppioneer/Argus/issues/82) · [Windows .183 修复与验证记录](https://github.com/tppioneer/Argus/blob/v0.6.0.183/openspec/changes/agy-turn-progress/verification.md)

仅供本人手动复核，不加入默认验收套件。适用于 Windows 10/11、PowerShell 5.1 或以上、带 JSON 支持的系统 SQLite。已使用模拟数据检查导出逻辑，尚待实机验证。脚本不会发送消息。

## 复核方法

用 Argus 0.6.0.183 或更高版本，在同一 Antigravity 普通会话分别请求简短概括、分段说明、只读工具分析。等每轮结束再继续，不引导、不排队、不主动停止。可直接在日常使用时观察。若自然产生单轮超过 10 分钟的持续输出，记录是否顺利完成。

## 复现后导出

1. 记下本轮开始及中断时间、时区、模型、Argus 和 agy 版本，截取错误提示。先核对已有回复和工具执行结果，避免重复执行。
2. 下载 [ZIP](Argus-AGY-82.zip) 并解压到可写目录。可先查看[脚本源码](Argus-AGY-82.ps1)。在运行 Argus 的 Windows 用户下，进入解压目录执行以下命令。若组织策略阻止运行，请保留提示并遵守本机策略。

```powershell
.\Argus-AGY-82.ps1
```

3. 尽量在继续对话前执行。脚本只读打开 `%USERPROFILE%\.argus\db\codex.db`，取最近五次普通 Antigravity 执行的状态、时间、片段和工具事件数、停止原因与可用的进程信息。输出在脚本同目录的 `Argus-AGY-82-*.json`，不自动上传。最新事件时间为 UTC，轮内时间单位为毫秒。旧版或未收到回执时可能缺少部分字段。
4. 核对报告后只提供相关轮次、版本、时间、模型和已遮盖敏感内容的报错提示。请勿公开完整会话、数据库、账号信息、密钥或本机配置。

ZIP SHA-256 为 `de0f0625d740aeb09a503d4e89d3e0c77835d59781e971d4a9f2e1753835657e`。
