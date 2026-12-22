## Why
工单交付把二进制写进源码历史，下载入口分散，难以辨别正式版和体验版。

## What Changes
REL-01 从 Windows 0.6.0.76 启用 GitHub Releases。新工单通过 Windows 联验后自动发布体验版。保留既有归档和标签，正式版另行确认。

## Impact
仅影响打包脚本、CI、下载和交付约定。客户端、接口与用户目录不变。
