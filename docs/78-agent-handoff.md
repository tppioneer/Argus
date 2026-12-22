# AG-02 · 额度处理与会话交接

Windows x64 0.6.0.51 · [OpenSpec](../openspec/changes/agent-handoff/design.md) · [交互依据](64-viewshot-v2-review.md)

UI-17、H01G 要求额度不足时保留原线程和已确认业务约束。额度提示只提供入口，避免自动切换导致误发。

## 界面

在会话内悬浮球展开执行者切换。预览当前进度、业务选择、验收点、约束与后续要求，确认后才在当前项目启动接手会话。

## 服务和数据

宿主依据来源会话与快照序号重建只读交接摘要，固定来源、项目与目标执行者。旧授权和未发草稿不传递。新会话独立记账，可回看旧会话的变更。

## 验收路径

使用已完成的子会话生成交接预览，确认并检查新会话的来源关联及上下文。仅选定目标收到交接文本，原会话、原审批、未发消息保持原样。需重新批准新会话的每项写入。

已确认业务问题、任务验收点及前后文按摘要预览，用户可补充下一步。已有变更正文作为本地只读快照，默认不把其文件全文发送给接手方。当前执行结束后才可以切换，队列不迁移。通过临时本机 OpenCode 会话核对来源引用、只读快照及恢复，通过真实 Codex 子任务核对业务决定。没有主动耗尽外部套餐。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 ca88ad7c4924b41e7ff9ff763e1fcf8bc959bf4fc0f420cd960fb1f7316d2840。

## Windows 交付

[构建 265a278](https://github.com/tppioneer/Argus/actions/runs/50836469518) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.51/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.51/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[transfer](evidence/ag-02/codex-transfer.png)。模型响应由本地测试服务提供。
