# Code signing policy · 申请准备稿（#39）

当前 Windows 体验版未签名。此稿不授予 MIT 许可，未向 SignPath 递交申请，也不表示维护者已确认 MFA 或批准签名。下载时请核对 GitHub Releases 的 SHA256SUMS.txt，保持系统安全设置开启。

## 待维护者确认

1. 当前 main 的提交作者为 tppioneer，历史始于 2026 年。作者记录不能替代版权归属证明。逐项确认自有源码、文档、设计、品牌和图标的权利后再决定根目录 LICENSE 与各安装包许可文本。
2. [SignPath Foundation 条件](https://signpath.org/terms)要求符合 OSI 开源许可、项目控制和源代码构建等条件。核实所有团队成员的仓库及签名平台 MFA，列明提交人、外部贡献审查人以及每次手动签名的批准人。角色名单待确认。
3. scripts/windows/build.ps1 汇集 Go 运行时和生产依赖声明。frontend/public/THIRD-PARTY-NOTICES.txt 已列 Inter、Noto Sans SC、LobeHub、Lucide、React、React DOM、Scheduler。发布前还需按锁文件和实际打包清单复查 Markdown、GFM、图表库与传递依赖，逐份核对许可证及字体、图标再分发条件。不得将第三方作品统一改为 MIT。
4. 条件满足后由维护者核对[申请表](https://signpath.org/apply)，接受服务条款并留存审核结果。未获批时不声明证书发布者。

## 隐私说明草案

桌面端使用用户目录下的 .argus 保存项目偏好、会话与运行记录。原生历史同步读取本机 CLI 账号、工作目录和历史信息，增量保留在本机，不触发模型推理。发送对话或授权 Bot 后，选定的 CLI 可按其服务配置将提示词、附件、项目上下文和执行结果发往对应服务。开启项目自动同步会在打开项目时调用本机 Codex。账号验证可能联网。使用前应核对 Agent 和模型服务商的隐私政策、企业配置和仓库授权。正式申请前还需核查第三方联网行为以及安装时的告知要求。

## 获批后的流程草案

由 GitHub Actions 从已核实的提交构建，人工批准主程序签名，验证发布者与 Authenticode 为 Valid 后再生成便携包、现场包和安装程序。安装程序另行批准签名和验证，任一环节失败即停止签名发布。最后生成校验清单。在 Windows 10 和 11 分别通过浏览器重新下载，记录系统版本、证书、校验值、启动及 SmartScreen 提示。签名不保证新文件立即具备信誉。
