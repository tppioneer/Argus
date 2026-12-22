# SCH-03 · 专注提醒与分组确认

Windows x64 0.6.0.49 · [OpenSpec](../openspec/changes/focus-decisions/design.md) · [交互依据](64-viewshot-v2-review.md)

UI-14 和 UI-15 以决定计数，共用确认仅适用于同批同项目只读任务。用户暂停输入可能仍在思考。

## 界面

提供工作间隙和持续摘要两种时机。只在明确结束阅读、回复完成或全部受阻时汇总，不抢焦点。支持稍后、逐项勾选与回到原处。

## 服务和数据

只读批次可创建单个项目确认决定，选中任务被放行，其余保持待答。版本化变更依命令标识重新查看。普通进度仍记入执行记录。

## 验收路径

核对三项共用一个决定、勾选部分并继续其余任务，以及文件查看、重启和阅读位置恢复。同一范围仅处理一次，待答、已授权和实际完成独立可辨，未勾选范围继续等待。

在仅分析批次选择「分组核对后分析」，可从待处理页面取消部分任务。未选任务的范围随之重算。普通「开始分析」沿用已确认的本版范围。行内文件审批需标记已查看，待处理内可直接展开本版源文件。原页面保持挂载，关闭待处理后恢复输入选区与阅读滚动。当前提醒以窗口内后台请求和执行状态汇总，不使用系统通知。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 1d6cc64bf177e69580490f5c2a088c84095e466536a648b2f0ab5a398a2154c0。

## Windows 回归修订

SCH-02 初版在从工作区进入 Bot 时新增了条件执行的 React 状态调用，导致 Windows WebView2 报错 #310，SCH-03 初版也受影响。将追加方式状态提前到可见性判断之前。两次初始构建均不推荐安装。修订版沿用 0.6.0.49，重新构建并通过同一套 Windows 脚本验证。

## Windows 交付

[构建 f0e165a](https://github.com/tppioneer/Argus/actions/runs/50835908766) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.49/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.49/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[bot-results](evidence/sch-03/codex-bot-results.png)。模型响应由本地测试服务提供。
