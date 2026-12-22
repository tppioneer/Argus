# AG-12 · Windows 0.6.0.78 设置中心与 Codex CLI

[OpenSpec](../openspec/changes/align-settings-discovery/design.md) · [体验版](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.78)

## 实机反馈和取舍

.77 的真实设置沿用审批弹窗间距，内容与操作区一起受高度影响，普通下拉菜单从触发器左侧展开。原有检测还把当前会话的程序作为全局筛选条件，安装位置变化时，即使枚举出新路径也可能无法选用。用户设备上的具体安装位置尚未核实。

## 界面与保存

- 两个工作区共用侧栏、搜索、页头、内容区、操作栏、外观预览、打开方式与提醒卡片。窗口上限 984 × 684 CSS 像素。常规高度的底栏为 64 像素，36 像素按钮垂直居中。菜单向行内对齐，不裁切内容掩盖溢出。
- 真实设置默认进入「Agent 与模型」，Mock 默认进入「常规」。真实页只显示宿主支持的功能，保留独立程序卡片、历史授权、登录核对和模型池。模拟项目和模型数据继续隔离。
- 常规、提醒、历史索引及范围、OpenCode 默认模型、会话和个人偏好通过底部「完成」统一保存。取消或关闭放弃草稿并还原主题。搜索框有文字时，Esc 也直接取消设置。指定 CLI、保存并导入、模型池保存仍是各自明确触发的即时操作。导入只提交索引授权与范围，不提交其他页的草稿。

## 本机探测

- 「重新检测」重新获取进程和 Windows 当前用户、系统的安装路径提示。支持官方目录、CODEX_INSTALL_DIR、CODEX_HOME 或用户 .codex 下的 packages/standalone/current、用户 .local/bin、PATH、APPDATA/npm、NPM_CONFIG_PREFIX 和 NVM_SYMLINK。解析 npm 内嵌、提升和旧版 x64 包，按原生路径去重。
- 「指定 CLI 路径」优先使用文件选择器返回的可信安装。codex.cmd、codex.ps1 只提供目录线索，不解析或运行脚本。保存解析后的本地原生程序路径到已有的 `~/.argus/db/programs.json`，随后重新检测。未发现程序、已找到但版本或协议不可用、未核对登录分开呈现。检测不安装、不发消息、不改账号或系统环境。
- 新会话和设置可选当前安装。恢复始终检查原会话 Program，缺失时保留历史。没有新增数据库表、版本门槛或权限。

## 验证记录

| 项目 | 方法与结果 |
| --- | --- |
| 布局 | Chromium 2560 × 1440，真实设置 React 组件配本地宿主替身。修复前底部间距 49 px，外观、网页和 Markdown 展开分别超宽 145、107、107 px。修复后间距 15 px，外观改为卡片，两菜单展开时内容区 scrollWidth 和 clientWidth 均为 752 px。浅深色切换、选择应用、取消还原通过。 |
| Mock | 浏览器预览通过主题预览、保存、重开、紧凑窗口及菜单操作，来源会话保持不变。 |
| 本机路径 | Go 主流程用临时文件验证独立安装、npm 自定义前缀、选择 npm 入口后重读原生路径。此项不启动 CLI。 |
| 构建 | 前端 32 项、契约回放、Go 主流程和 vet、39 份设计参考、Windows x64 交叉构建、便携与现场包哈希核对通过。 |
| Windows CI | 发布前在 Windows WebView2 分别从 PATH 与 CODEX_INSTALL_DIR 使用官方 CLI，核对设置、版本、协议和对话。截图见对应运行的 Argus-Codex-conversation 附件中 codex-live-agents、codex-general。模型响应由回环服务提供。 |
| 现场复验 | 原设备的 2K 缩放、实际安装路径和原生选择器仍待实测。无需为测试重装或重登。 |

## Windows 客户端截图

[首次构建](https://github.com/tppioneer/Argus/actions/runs/51039923299) 的 Windows WebView2 客户区为 1024 × 720，使用官方 CLI 和隔离的测试目录。这两张图分别展示常规菜单、独立安装的识别结果。后续发现搜索框拦截 Esc，修正了该按键处理。截图仅作为界面证据，整体验收以发布提交的运行记录为准。

![常规和网页链接菜单](evidence/ag-12-windows/codex-general.png)

![Agent 与模型中的 Codex 安装信息](evidence/ag-12-windows/codex-live-agents.png)
