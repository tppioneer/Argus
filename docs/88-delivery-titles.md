# ISSUE-07 · 按任务标题和已验证来源核对交付

Windows x64 0.6.0.61 · [OpenSpec](../openspec/changes/delivery-titles/design.md) · [交互依据](64-viewshot-v2-review.md)

[问题 #7](https://github.com/tppioneer/Argus/issues/7) 中仅凭自动生成的分支名无法判断所选任务。

## 界面

在选择与最终确认中按行列出任务名、验证范围修订、原单与关联单。无单号显示来源摘要，未纳入验证的补充项独立标识。保留分支、目标和差异。

## 服务和数据

按会话和任务标识关联 GitPreview 与批次版本。任务范围变化后重置核对，重新确认前不能继续提交。未核对的新增项不计入已验证范围。

## 验收路径

选择关联两个单号的已验证分支，在选择页及确认页核对相同来源与另列的后续补充。每行能独立辨认任务，原验证及差异仍可查阅。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 278de007b0fe6680be0ace14fbac07783d87b7b2510e78cb16d94eb846ac4e2c。

## Windows 交付

[构建 0715264](https://github.com/tppioneer/Argus/actions/runs/50851202173) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.61/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.61/Argus-Setup-Windows-x64.zip.sha256)
