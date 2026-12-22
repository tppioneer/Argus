# AG-08 · 独立 ZCode Protocol 的订阅和恢复

Windows x64 0.6.0.68 · [OpenSpec](../openspec/changes/zcode-stdio/design.md) · [交互依据](64-viewshot-v2-review.md)

独立发行版使用严格 NDJSON，不能用 ACP 或 Codex 握手，也不能用非交互 prompt 兜底。

## 界面

指定独立发行包 bin/zcode.mjs，检查程序版本、隔离目录、当前账号模型和订阅快照。诊断通过后可在独立会话与 Bot 做文本分析。

## 服务和数据

按官方源码 82a618d 的独立包结构、ZCode Protocol 1 与 session 系列方法实现。新建与恢复重复指定禁用工具、无 MCP 与隔离工作目录，按会话和序号消费事件。问答绑定原请求，工具授权返回拒绝。

## 验收路径

通过子进程协议样例核对创建、订阅、答复、事件去重、恢复与停止。只接受结构化终态。没有匹配的独立程序及有效隔离时只做诊断和历史回看。

## 发行与核对

依据 [独立构建脚本](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/scripts/build-zcode.mjs)、[运行入口](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/scripts/zcode-distribution/runner.mjs) 与[协议定义](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/packages/shared/src/zcode-protocol/index.ts)。对应源码根版本 4.2.0。桌面 V4 topic 和独立包 session 系列并存，独立包仍声明 ZCode Protocol 1。Windows 安装目录必须含 zcode-runtime 清单、bin/zcode.mjs 和 agent/zcode.cjs。用官方 Node 入口传递参数数组，设置 ZCODE_DATA_BASE_DIR 为用户 .argus/zcode。只识别专用目录配置的模型。

首轮与恢复均绑定无工作流、无额外目录、无 MCP、仅保留不存在的工具名的 allowlist，拒绝许可，禁止把命令行 prompt 用作降级。诊断只探测空目录和快照。版本未在上述协议样本核对范围内时保留诊断。TestZCodeSession 使用独立进程和源码字段样本验证会话、单选、拒绝工具、恢复、去重及停止。上游公开发行页只提供桌面二进制，未取得可实测的同版独立发行包。本项不计为 ZCode 实机或服务验收。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 12fab5532591b03293d1ce02ec1f50c97695f0f946903bd6eeee8c28fe889281。

后续在 [AG-10.1](98-native-checkout.md) 用固定源码编译出独立程序，修订了权限字段和冷恢复游标。这里保留 AG-08 当时的验收范围。

## Windows 交付

[构建 32b6648](https://github.com/tppioneer/Argus/actions/runs/50855221529) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.68/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.68/Argus-Setup-Windows-x64.zip.sha256)

此构建保留作历史记录。单一安装的交接摘要在 0.6.0.69 恢复，建议使用 [0.6.0.71](21-windows-release.md)。
