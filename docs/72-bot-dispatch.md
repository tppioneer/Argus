# BOT-03 · 独立会话与执行回传

Windows x64 0.6.0.45 · [OpenSpec](../openspec/changes/bot-dispatch/design.md) · [交互依据](64-viewshot-v2-review.md)

UI-07 需要可恢复的单项目任务与消息通道，执行不依赖打开 Bot 页面。

## 界面

确认后开始只读分析，保留异项目输入，所有对话可查询本 Bot 历史。附件预览后核对项目。支持暂停新派发、追加独立分析、询问主控、查看来源、预览及导出选中批次。

## 服务和数据

服务按持久批次版本发起独立原生会话。执行、任务指向与消息同事务提交。唤醒仅在状态改变时触发，读取持久化结果 ID，不用自然语言判断成功。重开暂停未完派发，旧意图不会再次发送。

## 验收路径

在临时项目批准计划，逐项收集子执行结果，重开原批次。每项可追踪到来源、独立会话与执行回执。追加内容只授予分析权限。异项目和未核实附件保留在草稿中。

当前每个批次为一个独立目标对话。历史对话下拉框按 Bot 查询。默认一次只派发一个子会话，暂停只影响后续派发。重新启动时不执行未完成的意图。导出仅取当前选中的版本。项目归属依赖已注册的项目名称和用户明确核对，不尝试通过模糊标题猜测未注册项目。附件展开为文本，仅支持用户主动选取的小型 Markdown 文档。

官方 CLI 与本地响应服务在临时项目完成五个分析任务，验证五个独立会话和结果。只读分析不会访问本机源码。文件修改须等独立工作树可用。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 8ba7d45a0f66440ab7c155cbf5b5d37327cac806079b6c075d35c07fba0bb1b7。

## Windows 交付

[构建 7501dcf](https://github.com/tppioneer/Argus/actions/runs/50833166761) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.45/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.45/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[bot-results](evidence/bot-03/codex-bot-results.png)。模型响应由本地测试服务提供。
