# Code signing policy 与隐私说明（#39）

## 许可

Argus 自有源码、文档与设计资料按根目录 [MIT LICENSE](../LICENSE) 开源，版权所有 © 2026 tppioneer。第三方组件保留各自许可，不统一改为 MIT：

- Go 运行时与实际链接的 Go 模块：构建时由 `scripts/windows/build.ps1` 生成 `GO-NOTICES.txt`。
- 前端生产依赖（含字体、图标及传递依赖）：`npm run build` 时由 `frontend/scripts/notices.mjs` 按 `package-lock.json` 重新生成 `THIRD-PARTY-NOTICES.txt`。包内缺少许可文件时，从 `frontend/notices/` 读取人工核对的文本；两者都没有时构建失败。
- Inter 与 Noto Sans SC 使用 SIL OFL 1.1，可随软件分发，但不得单独出售字体。LobeHub 图标按 MIT 使用，图标所示品牌名称和标志归各自权利人。

安装程序、免安装包和现场包都附带 `LICENSE.txt`、`GO-NOTICES.txt` 与 `THIRD-PARTY-NOTICES.txt`。

## 签名状态

**当前 Windows 体验版未签名。** 尚未向 SignPath Foundation 递交申请，发布页不声明任何证书发布者。请从 [GitHub Releases](https://github.com/tppioneer/Argus/releases) 下载，用同一版本的 `SHA256SUMS.txt` 核对文件，并保持系统安全设置开启。

获批后，签名证书由 [SignPath Foundation](https://signpath.org) 提供，Windows 显示的发布者为 SignPath Foundation。

| 角色 | 成员 |
| --- | --- |
| 代码作者（Committers） | [tppioneer](https://github.com/tppioneer) |
| 外部贡献审查人（Reviewers） | [tppioneer](https://github.com/tppioneer) |
| 签名批准人（Approvers） | [tppioneer](https://github.com/tppioneer) |

签名规则（获批后生效）：

1. 只签署 GitHub Actions 从本仓库公开提交构建的产物，不签署本地构建或第三方二进制。
2. 每次签名请求由批准人人工确认。先签署并验证 `Argus.exe`，再用同一份已签名主程序生成免安装包、现场包和安装程序，安装程序另行签署。
3. Authenticode 验证不是 `Valid`，或发布者与获批证书不一致时，停止本次签名发布，不把未签名文件标为已签名。
4. 校验清单 `SHA256SUMS.txt` 从最终产物生成。

递交申请前，维护者需确认 GitHub 与 SignPath 账号已启用多因素认证，并按 [SignPath Foundation 条件](https://signpath.org/terms) 核对项目资格。

## 首次运行时的 Windows 提示

未签名或新签名的文件从浏览器下载后，Windows 可能显示「Windows 已保护你的电脑」。确认文件来自本仓库的 Releases 且 SHA-256 与清单一致后，可点击「更多信息 → 仍要运行」。

- 推荐普通用户使用安装程序 `Argus-Setup-Windows-x64.exe`：只在运行安装程序时可能出现提示，安装后从开始菜单启动不再提示。安装程序默认装到 `%LOCALAPPDATA%\Programs\Argus`，无需管理员权限。
- 免安装包 `Argus-Windows-x64.zip` 每个新版本解压后首次运行都可能出现提示。
- 不要为运行 Argus 关闭 SmartScreen 或 Defender，也不要导入来路不明的证书。

## 隐私说明

桌面端使用用户目录下的 `.argus` 保存项目偏好、会话与运行记录，Argus 本身不收集遥测，也不上传这些数据。

- 原生历史同步读取本机 CLI 的账号、工作目录和历史信息，增量保留在本机，不触发模型推理。
- 发送对话或授权 Bot 后，所选 Agent CLI 会按其服务配置，把提示词、附件、项目上下文和执行结果发送到对应的模型服务。
- 开启项目自动同步后，打开项目时会调用本机 Codex。检测 Agent 登录状态可能联网。

这些数据的处理受各 Agent 与模型服务商的隐私政策约束。使用前请核对服务商条款、企业配置和仓库授权。
