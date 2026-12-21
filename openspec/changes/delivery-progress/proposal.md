## Why

[问题 #3](https://github.com/tppioneer/Argus/issues/3) 的重复等待文案不随实际结果更新。

## What Changes

单个分支只显示一份实时进度。生成说明、Git 进行中显示等待，结束后直接替换成提交、推送、MR 或停止结果。重新核对清除上次下发错误。

## Impact

按会话读取当前 GitReceipt 的 Stage、Commit、Push、MR、Note。移除二次缓存成功发出的提示。各分支独立更新，重新读取时保留可识别的分支行。
