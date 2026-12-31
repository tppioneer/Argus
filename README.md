# Argus ACP 接入诊断

独立维护 Windows x64 诊断工具。可以单独检出此分支、验证、打包，无需安装或构建 Argus 客户端。

[使用说明](docs/154-acp-diagnostics.md) · [设计与验证记录](openspec/changes/diagnose-acp-agent/) · [下载首版 1.0.0](https://github.com/tppioneer/Argus/releases/download/v0.6.0.218/Argus-ACP-Diagnostics-Windows-x64.zip)

默认只做静态检测。主动验证会向目标 Agent 发送两条短消息，可能消耗额度并留下原生会话。导出前请预览脱敏报告。

## 单独构建

在 Windows x64 安装 Go 1.27.5 和 PowerShell 7.4 或更新版本。图形窗口需要 Microsoft Edge WebView2 Runtime。以下命令在 PowerShell 中执行。

```powershell
git clone --single-branch --branch acp-diagnostics --depth 1 https://github.com/tppioneer/Argus.git Argus-ACP
Set-Location Argus-ACP
go test -mod=readonly -count=1 ./...
pwsh -NoProfile -File scripts/windows/acp-diagnostics.ps1
Get-FileHash build/packages/Argus-ACP-Diagnostics-Windows-x64.zip -Algorithm SHA256
```

压缩包和对应的 `.zip.sha256` 校验文件在 `build/packages` 下。普通打包无需 Node.js。

## 自动验证

推送到本分支后，[Windows 工作流](https://github.com/tppioneer/Argus/actions?query=branch%3Aacp-diagnostics) 在临时 WebView2 窗口中连接本地模拟 Agent，验证主流程，然后单独构建正式工具。可从对应运行的 Artifacts 下载压缩包与校验文件。此流程不发布 Argus 客户端，也不代表企业环境验证结果。

本分支从 [v0.6.0.218](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.218) 分离。客户端在 [main](https://github.com/tppioneer/Argus/tree/main) 独立维护。
