# Q33 · 带会话数据的 Windows 升级和恢复

## 目标与范围

V1.0 的安装和升级验收需要确认原会话与偏好仍可用。此前 Windows 安装流程核对安装文件、数据库存在和安装前后的哈希，Go 主流程单独核对旧库快照。此增量把记录核对加入 Windows 安装流程。沿用现有安装向导和 SQLite v3，不新增客户端入口、后台服务或业务命令。客户端版本更新到 0.6.0.32，界面仅更新关于页版本。

## 流程设计

1. 只在一次性环境运行安装演练。先校验固定 M01 包，安装并在临时 Profile 启动，退出后确认空库为 v2。使用已有的模拟契约样例和保存 SQL 填入完整会话及深色偏好。核对归属项目、会话、模型和完整检查点。
2. 在原位置安装当前客户端。安装器退出后先核对旧数据库未被替换，首次启动客户端后核对已迁移到 v3。独立核对迁移前的 v2 快照及已迁移的用户数据。
3. 保留原目录。只将备份的单个数据库复制到另一个全新临时用户的空 db 目录。在该目录启动同一生产程序，正常退出后核对完整会话、偏好和版本。卸载后再核对两个目录的数据保留。
4. 仅输出示例数量、版本和校验结论，不上传数据库、对话或路径。Windows 证据随现有原生显示产物保存。校验工具不进入客户端、便携 ZIP 或安装程序。

使用正常迁移与从快照还原的主流程，不故意制造迁移失败。失败时保留原库、事务回滚和手工还原步骤见[恢复说明](21-windows-release.md)。该演练不证明故障注入、实体设备或外部 Agent 的恢复。

## 本地记录

在 Linux 的随机临时目录内用迁移 001 和 002 创建 v2 库，写入现有 walkthrough 示例。分别使用 Go 存储服务打开旧库和复制到全新目录的 v2 快照。核对写入后、迁移后、快照和从快照重开四份记录，版本依次为 2、3、2、3。都包含 1 个会话、8 条消息、1 份报告、1 组执行结果、8 条命令回执。完整检查点、深色偏好和上次使用的项目、会话、模型均一致。

PowerShell 语法检查、32 项前端主流程、13 个契约事件回放、Go 主流程、go vet、39 份冻结参考核对和 Windows x64 便携 ZIP 校验通过。

## Windows 安装验收

[Windows 运行 50750182819](https://github.com/tppioneer/Argus/actions/runs/50750182819)使用固定 M01 和 6f088e0 的安装包。生产程序启动 3 次，安装后启动旧版、覆盖升级后启动新版、从快照恢复后在另一临时目录启动新版。4 次数据核对均通过。卸载后两个目录的数据库哈希均未改变。[验收 JSON](evidence/q33-windows/upgrade-profile.json)来自[原生验收归档](https://github.com/tppioneer/Argus/actions/runs/50750182819/artifacts/17415903243)，归档 SHA-256 为 `5b5193d6f1a2e2c32e5768e2e4627505c5e8fc6c6c5f57a4c3a5f835779436b4`。

| 检查时点 | schema | 会话 | 消息 | 报告 | 结果 | 回执 | 完整检查点与偏好 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| M01 的临时库写入样例 | 2 | 1 | 8 | 1 | 1 | 8 | 一致 |
| 新版覆盖安装并启动 | 3 | 1 | 8 | 1 | 1 | 8 | 一致 |
| 迁移前自动快照 | 2 | 1 | 8 | 1 | 1 | 8 | 一致 |
| 新目录恢复快照并启动 | 3 | 1 | 8 | 1 | 1 | 8 | 一致 |

[另行采集的宿主尺寸和输入记录](evidence/q33-windows/native.json)使用 WebView2 158.0.4370.61。12 组窗口记录均为 96 DPI。合成输入得到 1 条两行消息，排队数为零。此项仍不覆盖微软拼音实体键盘候选、长按回车及 125% 和 150% 系统缩放的实机操作。

## 0.6.0.32 桌面记录

[本次 Windows 回归](https://github.com/tppioneer/Argus/actions/runs/50750182819)通过。下列截图来自独立的 WebView2 验收宿主，使用模拟项目，与生产版安装演练分开采集。[完整归档](https://github.com/tppioneer/Argus/actions/runs/50750182819/artifacts/17416548841)共 241 张截图，ZIP 的 SHA-256 为 `b0403732918f5d567f9f057d2fd4bef23a7b848ff79c576e6d3005e824a32c4a`。

| 入口 | 结果 |
| --- | --- |
| ![设置](evidence/q33-windows/settings-general.png) | ![当前版本](evidence/q33-windows/settings-about.png) |
| ![项目管理](evidence/q33-windows/catalog-projects.png) | ![跨项目搜索](evidence/q33-windows/catalog-search.png) |
| ![会话整理](evidence/q33-windows/session-menu.png) | ![选择目标列表](evidence/q33-windows/session-location.png) |
| ![移动后](evidence/q33-windows/session-filed.png) | ![小窗口重启后](evidence/q33-windows/session-reopened.png) |
