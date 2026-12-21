# Q28 · 聊天链接与默认打开方式

## 设计范围

V0.5，依据 [C11 行内链接](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C11.json)、[C12 访问地址](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C12.json)、[C13 悬停路径](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C13.json)、[C14 停止与清理](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/C14.json)和 [P04 打开方式](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/specs/P04.json)。本期仍采用本地模拟，保留 Windows 客户端的设置入口。

- 在「设置 → 默认打开方式」分别选择 HTTP(S) 浏览器与 .md 编辑器。保存后所有会话使用当前两项设置，重开后保持。取消不应用编辑值。仅影响 Argus，不改 Windows 文件关联。
- 消息内行文可以带本机地址、Markdown 链接和当前消息附带的代码。悬停或键盘聚焦时显示完整目标及应用。点击链接或选取路径后收起浮层，避免挡住图片等相邻操作。再次悬停或键盘聚焦可重新显示。收起的浮层不应扩大聊天区的横向滚动范围。网址与 .md 点击后在原处提示将交给哪个应用，不新增页签。报告卡的文件名遵循 Markdown 设置，「查看报告」仍查看消息里已有的报告内容。
- 站点卡包含本地绘制的示例缩略图和独立的本机与局域网地址。沿用模拟路径复制约定，按钮选中完整路径或网址，用户可按 Ctrl+C。应用不写入系统剪贴板，不探测服务，不抓取网页，不启动外部程序。模拟提供方可明确给出已停止状态，此时地址和已清理的文件仅可选取原值。
- 代码只按当前消息的 sources 精确匹配。脚本只打开已有只读代码栏，不读磁盘，不执行。关闭代码栏后焦点回到原链接，草稿保留。仅对完整回复启用链接。

## 技术方案

扩展可选的 Message.site 描述本次服务示例。正文仍存纯文本，解析限定的行内 Markdown 链接、HTTP(S)、IPv4 加端口和强调片段，React 以文本节点显示。普通链接和来源附件保持原始值，代码按消息 ID 与文件索引恢复。默认应用从当前工作区快照读取。点击、悬停和地址选取只更新窗口局部状态。SQLite v3 不增加表或迁移，不引入网络和系统调用。

## 主流程

设置浏览器与编辑器，发送「只发链接就好。」和「复测脚本和报告放在哪？把本机和局域网的访问地址也发我。」核对行内链接、站点缩略图、本机与局域网地址、完整路径及脚本只读预览。重开后核对设置与原消息。仅使用模拟业务数据和主流程测试。

## 本地验证

- 前端主流程 28 项通过，契约 13 个事件回放一致。Go 主流程、SQLite、go vet 和 39 份冻结参考核对通过。便携 ZIP 校验、Windows x64 图标、清单与 GUI 子系统检查通过。
- Chromium 独立存储主流程通过。[选择应用](evidence/q28-browser/links-tools.png)、[行内链接](evidence/q28-browser/links-inline.png)、[本机与局域网](evidence/q28-browser/links-site.png)、[悬停](evidence/q28-browser/links-md.png)、[查看代码](evidence/q28-browser/links-script.png)和[重开](evidence/q28-browser/links-reopened.png)来自本地预览。验证两种地址分别指向预期值、局域网地址全选、脚本行号、关闭后焦点及草稿、重开后快照和两项默认应用。此处未使用 Windows SQLite。
- 范围差异见截图。沿用当前会话的模型、状态、报告入口及悬浮球，缩略图用本地样式绘制。默认工具位于独立的设置子对话框，仅覆盖 P04 的默认打开方式。停止服务与文件清理的显示按 C14 设计，未加入主流程验收。
- [首次 Windows 运行](https://github.com/tppioneer/Argus/actions/runs/50728883074)发现点击 Markdown 后浮层遮挡相邻的放大图片操作。改为点击、选择路径或 Escape 收起，键盘聚焦与再次悬停显示。更新主流程确认点击后浮层收起，重新生成便携包。
- [第二轮 Windows 回归](https://github.com/tppioneer/Argus/actions/runs/50730577468)通过。人工核对截图发现打开右侧脚本后收起的浮层仍会扩大消息区滚动范围。改为仅在浮层可见时允许其超出链接，补充分栏阅读时聊天区内容宽度与可用宽度相等的主流程检查。

## Windows 实拍与设计对照

[8bb9e7a 的 Windows 回归](https://github.com/tppioneer/Argus/actions/runs/50732243813)通过。工作流在 Windows 上安装、升级和重开生产包，另用 Wails 验收宿主与 WebView2 检查会话和 SQLite 恢复。两种默认打开方式、消息路径和站点信息重开后一致。浮层收起后可以放大相邻图片。脚本分栏时聊天区无水平滚动，输入框保留草稿。[安装包和校验值](21-windows-release.md)对应 0.6.0.27，未签名。

[截图归档](https://github.com/tppioneer/Argus/actions/runs/50732243813/artifacts/17409805257)含 205 张 PNG，ZIP 的 SHA-256 为 `a5d3c518ab2aef62bc35f4b5af869ef5e18fbb5c9e22c07af28350eec0d73c9e`。表中直接引用冻结版本的图稿，右列采用 1340 × 836 客户区实拍。设计图包含桌面背景，实拍仅包含应用窗口。

| 冻结原型 | Windows WebView2 |
| --- | --- |
| ![C11](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C11-inline.png?raw=true) | ![行内链接](evidence/q28-windows/links-inline.png) |
| ![C12](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C12-website.png?raw=true) | ![本机与局域网](evidence/q28-windows/links-site.png) |
| ![C13](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/C13-markdown.png?raw=true) | ![悬停 Markdown](evidence/q28-windows/links-md.png) |
| ![P04](https://github.com/tppioneer/Argus/blob/e0920684942f504e5e29bccc3cc4fdf3096c7335/design/screenshots/P04-open-with.png?raw=true) | ![打开方式](evidence/q28-windows/links-tools.png) |

[查看右侧脚本和草稿](evidence/q28-windows/links-script.png) · [1000 × 600 重开会话](evidence/q28-windows/links-reopened.png)

本轮业务使用 Mock，未连接真实 Agent、外部服务或 IDE。主流程没有访问示例路径、启动站点或写入剪贴板。Windows 运行器的截图不涉及实体键盘和多屏缩放验收。
