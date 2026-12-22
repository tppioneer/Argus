# ISSUE-05 · 区分验证范围和补充验收点

Windows x64 0.6.0.58 · [OpenSpec](../openspec/changes/verification-sources/design.md) · [交互依据](64-viewshot-v2-review.md)

[问题 #5](https://github.com/tppioneer/Argus/issues/5) 中已推送的验证结果被用于后来关联的补充要求。旧版本依据首次进入修改的修订恢复范围。

## 界面

来源逐项区分验证覆盖和待核对。保留原分支、修改记录和回执。由用户单独派发补充只读分析，新任务不继承交付许可。

## 服务和数据

修改前锁定来源数量及修订，验证后只覆盖此次输入的验收点。旧记录按任务与执行 ID 查询不可变的修订。后续关联不修改原执行，汇总、回看和导出使用同一口径。

## 验收路径

在上传任务中关联补充单，完成验证及推送，再补充验收点，重新打开后确认补充只读分析。已验证与待核对分开，保留原结果，不自动派发、修改或交付。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 46a4101821d5ad3483ecd9143ccafa769341611b1ceb143f4988454245fc3c1d。

## Windows 交付

[构建 110634b](https://github.com/tppioneer/Argus/actions/runs/50850528442) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.58/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.58/Argus-Setup-Windows-x64.zip.sha256)
