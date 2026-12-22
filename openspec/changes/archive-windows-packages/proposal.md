## Why

REL-01 已将新包交给 GitHub Releases。旧的 releases 目录仍随 main 的当前检出下载约 808 MiB，且安装验收和历史文档依赖这些文件。

## What Changes

REL-02 从清理前的 main 提交创建 release-archive 分支，校验完整性后通过普通提交移除 main 的 releases 目录。历史下载改用归档地址，Windows 升级样本使用固定提交按文件取回。

## Impact

仅涉及仓库、文档和 CI。保留完整历史及所有已有标签。无客户端功能变化、数据迁移或新版本发布。
