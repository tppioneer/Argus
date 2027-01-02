# PERF-02 · Windows 长会话持续验证

## Why
#123 的长时间验收超过主发布作业的时限。短时翻页采样不能说明两小时的资源趋势。

## What Changes
增加按需执行的 Windows 工作流，利用现有 WebView2 捕获宿主和本机回环服务。主发布不等待长测。详见 [执行设计](../../../docs/170-windows-chat-soak.md)。

## Impact
只变更 CI、测试夹具与验收材料。产品、安装包、数据库结构及 PR #131 保持原状。
