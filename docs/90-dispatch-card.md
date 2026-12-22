# ISSUE-08 · 以派发卡片区分 Bot 指令与手写消息

Windows x64 0.6.0.63 · [OpenSpec](../openspec/changes/dispatch-card/design.md) · [交互依据](64-viewshot-v2-review.md)

[问题 #8](https://github.com/tppioneer/Argus/issues/8) 的子会话把程序拼装的提示词当成用户原话。

## 界面

派发卡片按问题单、验收点、依赖结论和业务要求分组，隐藏空分组。保留完整指令入口。普通手写内容仍标为「你」。

## 服务和数据

把派发时的范围快照随消息保存，模型输入沿用原指令。旧子会话仅匹配第一条带旧派发格式的消息，不把后来手写消息认作派发。

## 验收路径

从任务列表打开来源会话，查看派发摘要、完整指令和有依赖的任务，再返回我的 Bot。来源清晰，空依赖不展示，权限与执行不受影响。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 34e3c60aaecb1dcfcd718d66f87b7f5821c2b4782fcfab4d1e5e86cd61fbb68a。

## Windows 交付

[构建 6126f70](https://github.com/tppioneer/Argus/actions/runs/50851752360) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.63/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.63/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[dispatch](evidence/issue-08/codex-dispatch.png)。模型响应由本地测试服务提供。

## V0.5 修复复核

Windows WebView2 使用真实 Codex CLI 和本机固定响应服务验证导航、派发卡片和返回。另用 Chromium 加载实际 Branches 组件，以模拟宿主回执核对两条分支在选择与确认两步分别显示原单和未覆盖补充单，等待数随回执从 2 降至 1 再降至 0。Go 主流程在临时工作树和本地裸仓核对原提交复用，git mr 使用替身。企业服务未连接。
