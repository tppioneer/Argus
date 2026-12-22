# AG-03 · 归档与回收

Windows x64 0.6.0.52 · [OpenSpec](../openspec/changes/archive-recovery/design.md) · [交互依据](64-viewshot-v2-review.md)

UI-18、63 至 67A 要求会话整理与删除工作区分离，默认仅归档，会话有改动时也能保留文件归档。

## 界面

从项目与历史任务进入回收空间。默认仅归档，勾选清理才进入逐项目复核。列出占用、保护原因和可归档范围，归档后可在历史区找回。

## 服务和数据

宿主重查结束状态、目录身份、任务归属与 Git 状态。仅删除确认过且干净的 Argus 专属 worktree，保留分支与回执。禁止强制清理。恢复会话不重放任何执行。

## 验收路径

在临时 Git 项目结束任务，归档后查看原文件，再核对并移除洁净工作树。归档保留文件与分支。确认清理只移除核准工作目录，工作树外的文件保留，按实返回结果。

验收采用临时 Git 仓库，执行任务工作树的实际替换、保留修改归档、在测试目录内提交后移除已核对的工作树，再确认项目原分支。清理采用 git worktree remove 的非强制模式，目录检查包含未跟踪和忽略文件。容量为普通文件字节总和，未计共享 Git 对象和文件系统分配差异。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 7450e4299dc6e7b96440078aae7e565022f8b0bd6d74d30707953c8a5264a583。

## Windows 交付

[构建 890b65d](https://github.com/tppioneer/Argus/actions/runs/50836926189) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.52/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.52/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[archive](evidence/ag-03/codex-archive.png)。模型响应由本地测试服务提供。
