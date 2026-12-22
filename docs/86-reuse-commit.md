# ISSUE-04 · 沿用原提交直接补做 Git 动作

Windows x64 0.6.0.59 · [OpenSpec](../openspec/changes/reuse-commit/design.md) · [交互依据](64-viewshot-v2-review.md)

[问题 #4](https://github.com/tppioneer/Argus/issues/4) 已有明确提交号的交付仍要求模型生成说明。

## 界面

已核实的原提交显示短 SHA 与下一步，禁止已提交后再选提交前同步。沿用路径不发消息、不依赖模型连接、无新提交。

## 服务和数据

在提交入口重新比对 HEAD、路径、分支、远端、干净状态、来源任务与回执。沿用提交时直接进入持久化 Git 阶段，沿用原文件摘要。新改动仍按会话请求说明。

## 验收路径

在临时项目仅提交后沿用同一 SHA 推送，随后按已推送范围创建模拟 MR。不新增模型请求，保留原提交，Git 每步分别记账。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 6c439f3a67eb56f9d814d284757e707a64d9872872522024227d4c2dc68b7805。

## Windows 交付

[构建 766002b](https://github.com/tppioneer/Argus/actions/runs/50850759872) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.59/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.59/Argus-Setup-Windows-x64.zip.sha256)
