# REL-01 · Windows 体验版发布

[下载中心](https://github.com/tppioneer/Argus/releases) · [首个体验版](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.76) · [OpenSpec](../openspec/changes/github-releases/design.md)

## 工单怎样触发发布

1. 每张工单递增 Windows 四段版本，同步资源文件、前端及锁文件、设计与验收说明。沿用提交标题格式 `GA-02 · 安装版与便携版的本地数据升级和恢复 · Windows 0.6.0.76`。工单号由大写字母或数字组成的前缀、短横线、数字序号组成，可带小版本，如 AG-10.1。标题使用空格和中点分隔。
2. 一张工单一次 push 到 main。使用 squash 合并时保留这个标题。CI 读取推送末条提交，核对 Windows 主程序和前端版本。普通文档提交和 PR 不发布。后续工单不要重复使用 .76。
3. 在 [Windows CI](https://github.com/tppioneer/Argus/actions/workflows/contracts.yml) 检查安装升级、便携启动、WebView2、两版 Codex 和适配器联验。主流程从本次构建打包，校验安装版与免安装版主程序一致。适配器沿用原有本地模型夹具，实机及外部服务验证单独记录。
4. 发布作业在全部检查通过后取得写权限，从本次运行的 Argus-Preview 读取验证过的文件。用四段版本建立 v 标签，指向交付提交。先上传到草稿，核对 GitHub 返回的四份文件摘要后才公开。交付记录链接到源码和该次 Actions 运行。

AGX-11 单独增加第五个附件 Argus-ACP-Diagnostics-Windows-x64.zip。发布前在临时 WebView2 窗口完成两种模式和报告预览检查，正式包不含调试入口或协议夹具。工具 zip 与原有三个包一并列入 SHA256SUMS.txt。其他工单仍按原规则发布。

## 版本说明

从 .177 之后的体验版开始，每次交付在 `docs/release-notes/` 增加以四段版本命名的 Markdown 文件。参考 [.177 示例](release-notes/0.6.0.177.md)，该示例不回写历史 Release。每次发布由交付者根据实际工单填写，不从提交标题推测分类。

1. [产品基础功能](release-notes/product.md) 由脚本放在开头。只有产品能力变化时才更新这份共用简介。
2. `## 本版新增功能` 下用 `- ` 逐项说明使用场景、入口和能完成的操作。没有新增时写「本版没有新增功能。」
3. `## 本版修复范围` 下用 `- ` 逐项说明受影响的模块、Agent 或平台、原先的现象和本次改善，相关 Issue 可附链接。没有修复时写「本版没有问题修复。」需要实机确认的效果应单独注明。
4. 安装条件、签名状态、下载选择、验收链接及工单由发布流程追加。版本说明随构建保存在 Actions 内，不增加 Release 下载附件。

在仓库根目录执行 `pwsh -File scripts/windows/release-notes.ps1 -Version 0.6.0.177` 可本地预览前三段。发布时以工单版本为准。

## 下载与维护

- 安装程序 Argus-Setup-Windows-x64.exe，免安装 Argus-Windows-x64.zip，现场工具 Argus-Device-Check.zip。SHA256SUMS.txt 收录前三项。GitHub 另附的 Source code 只含源码。截图、日志和验收记录保留在 Actions 或文档。
- 自动流程仅允许 Pre-release，关闭 Latest。正式版需要产品负责人明确确认后另行发布。下载中心指向 Releases 列表，避免 latest 跳过体验版。
- 上传中断时重跑同一次发布作业，复用同一提交、同名体验版草稿，仅补传缺少的附件。若校验不一致，检查原产物并保留草稿。已公开的版本不覆盖，修正要用新版本。
- 本地打包写入已忽略的 build 目录。[REL-02](106-release-archive.md) 将旧包归档到 release-archive。CI 从固定提交检出 M01 和 .74 样本，核验原始摘要。main 禁止跟踪旧目录和 Windows 客户端包。

## 首次发布

[GA-02 验收](103-profile-upgrade.md) 的源码为 [31ef477](https://github.com/tppioneer/Argus/commit/31ef477f8d08eade2344b95fbde779a4bc3e31e8)，安装 ZIP 在后续提交 bb3ab8e 归档。v0.6.0.76 指向原始构建提交。仅此一次提取原始 EXE，并按[三份原始 SHA-256](21-windows-release.md#ga-02--06076-历史归档)核验两份 ZIP 与 EXE。REL-01 不改变客户端版本。

本地检查覆盖前端 32 项主流程、Go 主流程和 vet、39 份设计参考、Windows 交叉打包及两个 ZIP 的校验。Windows 实际安装和公开附件以对应的 CI 和 Release 为准。

### 首版核验记录

- [Windows CI](https://github.com/tppioneer/Argus/actions/runs/50946337707) 的主流程、两版 Codex 与适配器检查通过。CI 读取原始归档并上传到草稿。回填老版本时，Actions 对既有草稿的发布请求返回 403。维护者通道创建指向 31ef477 的标签并只更新草稿发布状态。复跑发布作业通过，未替换任何附件。
- 公开状态为 Pre-release。重新下载四个附件，三份文件经 SHA256SUMS.txt 校验，并与 GA-02 归档逐字节核对一致。[清单](https://github.com/tppioneer/Argus/releases/download/v0.6.0.76/SHA256SUMS.txt) 本身的 SHA-256 为 `83ce582e9e8efbbe09e2eb9d88b74fb5f205c91bb888609adcea5170a6caa489`。
- 首次回填逻辑随验收结束移除。后续草稿直接绑定工单提交，公开时只修改发布状态。新工单创建草稿、上传、检查和发布的主流程已用本地模拟接口演练。首次新版本自动发布的线上结果待下一张工单记录。
