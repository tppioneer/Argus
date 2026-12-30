<a id="top"></a>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/argus-dark.png">
    <img src="docs/assets/readme/argus-light.png" width="100%" alt="Argus — Many agents. One workspace.">
  </picture>
</p>

<p align="center">
  在 Windows 上统一管理多款 Agent 的原生会话，跟踪并行进度，让 Bot 自主编排任务。
</p>

<p align="center">
  <a href="https://github.com/tppioneer/Argus/releases"><img src="docs/assets/readme/windows.png" width="182" align="middle" alt="下载 Windows 版"></a>
</p>
<p align="center">
  <a href="#start">快速开始</a>　·　<a href="#sessions">功能介绍</a>　·　<a href="https://github.com/tppioneer/Argus/issues">问题反馈</a>
</p>

![版本发布工作台，六个会话中两个已完成、三个进行中、一个等待回复](docs/assets/readme/workbench.png)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/agents-dark.png">
    <img src="docs/assets/readme/agents-light.png" width="668" alt="支持 Codex、OpenCode、DSH、ZCode 和 Antigravity">
  </picture>
</p>

---

<a id="sessions"></a><img src="docs/assets/readme/label-sessions.png" width="196" alt="01 · Native sessions">

## 按项目管理原生会话

在 Codex 里讨论过搜索逻辑，又用 ZCode 调整了登录页？同步项目后，五款 Agent 的会话按目录归在一起。你可以按最近活跃时间浏览，也可以按 Agent 筛选。选择一条会话，Argus 会核对来源和原线程，支持续聊时可以直接接着问。

![orbit-web 项目按时间列出五款 Agent 的六条会话，右上角可搜索或按来源筛选](docs/assets/readme/sessions.png)

<details>
<summary>查看原线程续聊示例</summary>

![在 Argus 中继续 Codex 的搜索条件与页码恢复会话](docs/assets/readme/resume.png)

如果会话已在原客户端归档，请先在那里取消归档，再回到项目页选择「立即同步」。只想停止在 Argus 中显示这条会话时，可以选择「从 Argus 移除」。原客户端会话会保留，后续同步也会跳过这条记录。

[项目同步](docs/127-project-subscriptions.md) · [同步会话管理](docs/139-synced-session-management.md)

</details>

---

<a id="boards"></a><img src="docs/assets/readme/label-boards.png" width="164" alt="02 · Workbench">

## 16 个会话，2 个等你回复

打开「工作台」，新建台面，把不同项目的会话关联进来。任务多时，工作台会把进行中和已完成的会话分别聚合，单独列出等你回复的问题。点击卡片进入原会话，回复后再返回台面。

![发布总览聚合了五个进行中和九个已完成的会话，单独显示 DSH 和 ZCode 的两个待回复问题](docs/assets/readme/workbench-grouped.png)

> 工作台跟踪在 Argus 发起的任务。仅从原客户端同步过来的会话显示「空闲」，不代表原客户端的实时状态。

---

<a id="bot"></a><img src="docs/assets/readme/label-bot.png" width="223" alt="03 · Bot orchestration">

## Bot 自主拆分、派发和汇总

在「我的 Bot」里选好主控和子 Agent，贴上问题单或本地分析文档路径，告诉 Bot 这次要做到哪一步。

> 把这 7 张 DTS 合并去重，最多并行 3 项。先分析，等我确认后再修改。

主控把两张复现步骤相同的问题单合并，分成 6 项任务。在这个例子里，3 项正在独立会话中分析，1 项排队，2 项等你确认业务规则。子任务回传结果后，主控会自动汇总。等待期间可以继续提问或追加任务。

![DTS 排查助手合并七张问题单，展示各子任务的执行者、进度和待确认事项](docs/assets/readme/bot.png)

---

<a id="start"></a><img src="docs/assets/readme/label-start.png" width="168" alt="04 · Quick start">

## 从第一个项目开始

适用于 **Windows 10 / 11 x64**，需要 [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。

1. **下载 Argus**　打开 [GitHub Releases](https://github.com/tppioneer/Argus/releases)，在最新体验版的 **Assets** 中选择安装程序 `Argus-Setup-Windows-x64.exe` 或免安装包 `Argus-Windows-x64.zip`。
2. **接入本机 Agent**　打开「设置 → Agent 与模型」，选择已安装的 Agent，核对登录状态和可用模型。尚未安装时，可在这里复制安装提示词。
3. **同步项目**　点击侧栏「项目」旁的 **＋**，选择「从 Agent 同步项目」，勾选项目和会话来源。打开项目即可查看会话。

> 体验版尚未签名，首次运行可能出现「Windows 已保护你的电脑」。请先用同一版本的 `SHA256SUMS.txt` 核对文件，确认无误后点击「更多信息 → 仍要运行」。推荐使用安装程序：只在安装时可能提示，之后从开始菜单启动不再提示。不要为此关闭系统防护。详见 [Code signing policy](docs/126-signing-preparation.md)。安装版和免安装版共用 `%USERPROFILE%\.argus` 下的本地数据。

### Agent 接入指南

| Agent | 接入方式 | 指南 |
| --- | --- | --- |
| Codex | Codex CLI | [原生审批](docs/140-session-permissions.md) |
| OpenCode | CLI / ACP | [会话权限](docs/141-agent-session-access.md) |
| DSH | DeepSeek Harness | [切换模型](docs/115-session-models.md) |
| ZCode | [桌面版](docs/137-zcode-desktop.md) / CLI | [恢复会话](docs/143-zcode-linked-history.md) |
| Antigravity | `agy` CLI | [检测登录](docs/113-agent-setup.md) |

可用能力取决于本机安装版本、登录状态和原生协议。上方截图使用 Argus 客户端前端和演示数据。

### 开发与反馈

[需求与验收](docs/01-requirements.md) · [开发计划](docs/02-roadmap.md) · [软件设计](docs/03-architecture.md) · [前端设计](docs/04-frontend.md) · [接口契约](docs/05-contract.md) · [Bot 架构](docs/63-my-bot-architecture.md)

<details>
<summary>Windows 构建与主流程验证</summary>

准备 Go 1.26+、Node.js 22.14+、PowerShell 7 和 WebView2。在仓库根目录执行以下命令。

```powershell
./scripts/windows/build.ps1
./build/windows/Argus.exe
```

前端使用 React 和 TypeScript，Windows 宿主使用 Go、Wails v3 和 SQLite。要运行主流程验证，在仓库根目录执行以下命令。

```powershell
go mod download
go mod verify
cd frontend
npm.cmd ci
npm.cmd run verify
cd ..
go test -mod=readonly -count=1 ./...
```

在 `frontend` 下执行 `npm.cmd run dev` 可打开使用独立模拟数据的浏览器工作区，`npm.cmd run demo` 在终端回放示例。原生窗控和真实 Agent 接入需在 Windows 客户端中验证。

[本地存储](docs/07-storage.md) · [设计基线](docs/06-baseline.md) · [OpenSpec](openspec/changes) · [Windows CI](https://github.com/tppioneer/Argus/actions/workflows/contracts.yml) · [打包与发布](docs/104-github-releases.md) · [早期交付记录与文档索引](https://github.com/tppioneer/Argus/blob/8e904a87cfd9740748b6c18795264a475fe63092/README.md)

</details>

### 许可与隐私

Argus 以 [MIT 许可证](LICENSE) 开源，版权所有 © 2026 tppioneer。第三方组件保留各自许可，发布包附带 `LICENSE.txt`、`GO-NOTICES.txt` 和 `THIRD-PARTY-NOTICES.txt`。签名规则与数据流向见 [Code signing policy 与隐私说明](docs/126-signing-preparation.md)。

[版本记录](https://github.com/tppioneer/Argus/releases) · [提交问题](https://github.com/tppioneer/Argus/issues) · [返回顶部 ↑](#top)
