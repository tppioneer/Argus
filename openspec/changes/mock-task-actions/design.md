## Context

ISSUE-02 · [Issue #2](https://github.com/tppioneer/Argus/issues/2) 与 [MOCK-UI 第 4、6 步](69-mock-ui.md) 涉及同一演练。新增两单后，六行任务和底部操作共用滚动区，按钮被输入区上沿截断。自动点击会先滚动按钮，原记录未发现遮挡。

## Goals / Non-Goals

小汐并行执行时将操作行放在输入区上方，与状态提示和输入框按顺序排列。任务列表独立滚动，折叠、展开或追加后无需滚动即可暂停、处理决定和推进。

## Decisions

只调整 React 演练组件与局部样式，保留原有权限、决定计数和交付逻辑。正式 Bot、接口、数据表与真实 Agent 均不变。

## Risks / Trade-offs

三项操作完整显示且可点击，任务列表不会覆盖操作行、状态提示或输入框。保留折叠和展开后的可用性。

## Migration Plan

保留已有真实会话和 Mock 数据。先核对主流程，再发布 Windows x64。
