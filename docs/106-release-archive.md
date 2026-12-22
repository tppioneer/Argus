# REL-02 · Windows 历史包归档

[历史文件](https://github.com/tppioneer/Argus/tree/release-archive/releases) · [清理前的固定快照](https://github.com/tppioneer/Argus/tree/ae5465e7cae792ffae7ed30038c882a016025fc3/releases) · [新版本下载](https://github.com/tppioneer/Argus/releases) · [OpenSpec](../openspec/changes/archive-windows-packages/design.md)

## 下载和恢复

release-archive 从清理前的 main 提交 ae5465e 创建，保留当时的整棵目录和历史。该分支只供查阅，不再追加新的包。新版本继续通过 [GitHub Releases](104-github-releases.md) 发布。

- 按版本目录下载旧安装 ZIP 和同名 .sha256 文件，使用 PowerShell 的 `Get-FileHash -Algorithm SHA256` 复核。归档根部的便携包和现场包对应 .76。再早的同名包请使用[历史交付记录](21-windows-release.md)中对应的提交链接。
- 只需要历史文件时可从 GitHub 单独下载。如已有完整仓库，可在仓库根目录执行下列命令，在仓库外另存整份归档。命令不会切换当前分支。

```sh
git fetch --no-tags origin release-archive
git archive --format=zip --output=../Argus-legacy.zip ae5465e7cae792ffae7ed30038c882a016025fc3 releases
```

## 对开发者的影响

main 通过普通提交移除旧目录，不重写历史，不移动任何标签。当前检出减少 847,031,661 字节，约 807.8 MiB。完整克隆仍包含旧版本。只需当前源码时可使用浅克隆。

```sh
git clone --depth 1 --single-branch --branch main https://github.com/tppioneer/Argus.git
```

涉及历史版本或冻结设计的本地校验仍需要相应的 Git 对象。此次仅调整仓库和构建，不递增客户端版本。

## 验收依据

- 远端归档目录树为 `bf23f0d78367c2451d3dd8a3d93b7cbc14e78faa`。149 个文件的路径、Git 对象和字节数与清理前一致，含 74 个 ZIP、74 个摘要文件和一份截图指南。已逐包验证 SHA-256。
- 43 份文档的 222 个下载引用已核对归档路径。另保留 116 个带原提交号的历史下载引用。抽取 .74 安装 ZIP、对应摘要和 .42 截图指南验证远端下载。
- [Windows CI](../.github/workflows/contracts.yml) 仅在主流程使用两个独立稀疏检出目录，分别取 M01 便携包（78dc23a）和 .74 安装 ZIP（ae5465e）。[安装脚本](../scripts/windows/installer.ps1) 在解压前对照原有 SHA-256。当前版本继续使用本次构建的安装程序和便携包。
