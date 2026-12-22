# ISSUE-06 · 按当前 Bot 的绑定项目展示导航

Windows x64 0.6.0.62 · [OpenSpec](../openspec/changes/bot-navigation/design.md) · [交互依据](64-viewshot-v2-review.md)

[问题 #6](https://github.com/tppioneer/Argus/issues/6) 中打开 Bot 后外层导航仍指向上一会话。

## 界面

我的 Bot 单独高亮，标题栏显示绑定项目及当前助手。普通会话恢复自己的路径和高亮，切换历史批次不会改变绑定。

## 服务和数据

由实际选中 Bot 向工作区提供名称和所属项目，使用渲染前同步。保持会话草稿和项目选择数据独立。

## 验收路径

从新会话进入我的 Bot，创建巡检助手，打开来源会话再返回。面包屑、输入区和侧栏与当前页面一致。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 95579874db9c1c300419214b1a27edf8938ac9a6224a9fa550a8710798c00731。

## Windows 交付

[构建 0d270b9](https://github.com/tppioneer/Argus/actions/runs/50851426396) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.62/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.62/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[bot-home](evidence/issue-06/codex-bot-home.png)。模型响应由本地测试服务提供。
