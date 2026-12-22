# ISSUE-03 · 按分支回执更新交付进度

Windows x64 0.6.0.60 · [OpenSpec](../openspec/changes/delivery-progress/design.md) · [交互依据](64-viewshot-v2-review.md)

[问题 #3](https://github.com/tppioneer/Argus/issues/3) 的重复等待文案不随实际结果更新。

## 界面

单个分支只显示一份实时进度。生成说明、Git 进行中显示等待，结束后直接替换成提交、推送、MR 或停止结果。重新核对清除上次下发错误。

## 服务和数据

按会话读取当前 GitReceipt 的 Stage、Commit、Push、MR、Note。移除二次缓存成功发出的提示。各分支独立更新，重新读取时保留可识别的分支行。

## 验收路径

先提交再同名推送，保持窗口打开核对各分支显示及下一次核对时的结果。只在实际执行期间提示等待，收到终态后不再保留等待文案。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 1890c05152be98bb87814276245bfbae6ea45149acd0a864a4f2570e422e1105。

## Windows 交付

[构建 64353e8](https://github.com/tppioneer/Argus/actions/runs/50850982447) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.60/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.60/Argus-Setup-Windows-x64.zip.sha256)
