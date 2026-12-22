# SCH-01 · 模型轮询与共享并发

Windows x64 0.6.0.47 · [OpenSpec](../openspec/changes/model-scheduling/design.md) · [交互依据](64-viewshot-v2-review.md)

UI-09 和 UI-10 要求普通会话和 Bot 使用相同的真实执行记录，区分模型负载与并发任务数。

## 界面

设置中维护本机模型标识，普通会话可选固定或自动，自动优先低负载并在相同负载时轮转。Bot 名称旁可选 1 至 8 个执行名额，默认 3，执行期间锁定。

## 服务和数据

真实库 v8 持久化模型池、轮转游标和执行分配记录。按活跃执行与等待状态统计负载。确认发送时在宿主锁内决定模型，成功受理后才提交游标。服务端限流仅标记当前执行。关闭恢复不补发。

## 验收路径

用本地服务及两个模型标识运行项目批次，检查至少两次分配及收尾释放。各批次共用 Bot 名额，等待人工输入不占名额。停止释放且历史保留。不设置手工 QPS。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 d1a3e14771a465b8707865c097509e8dfdceab57794cb496c87cc29a76adec47。

## Windows 交付

[构建 799cf69](https://github.com/tppioneer/Argus/actions/runs/50834367580) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.47/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.47/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[bot-pool](evidence/sch-01/codex-bot-pool.png)。模型响应由本地测试服务提供。
