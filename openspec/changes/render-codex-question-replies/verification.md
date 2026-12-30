# HIST-88 验证记录

- OpenSpec 严格校验通过。前端 npm ci、npm run verify 通过，33 项主流程测试和 13 个事件回放一致。解析样例包含中文、换行和转义引号，序列化前后原文保持不变。
- Go 全量主流程通过。TestCodexRecordedReplyImportAndResume 用 thread/read 协议样例合并分段用户消息，再核对同一线程历史。只有一条 user 记录，原文和轮次保留，没有生成待处理请求。
- Chromium 运行 LiveWorkspace，演示宿主数据包含两组问答和一个附件。浅色、深色下均验证问答顺序、原文展开与收起、重新加载后的单条展示。
- Windows 自动验收在 live-journey.mjs 使用隔离目录、官方 Codex 进程和本地模型回环，检查已回答内容、原文、重启恢复后的条数和请求次数。以本次 GitHub Actions 两个 Live conversation 作业结果为准，截图为 codex-resume 和 codex-resume-dark。
- 未接入用户真实账号。#82 继续等待实机诊断，#39 暂缓。
