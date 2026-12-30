# EXT-13 实测范围

[各工单](146-extension-delivery.md) · [Windows 验收清单](../openspec/changes/manage-agent-tools/verification.md)

| 原端 | 当前依据 | Windows 待验 |
| --- | --- | --- |
| Codex 0.179.0 | Linux 临时 Home 运行官方 CLI 的 HTTPS、按需启动注册和 get 回读，样例插件源注册与安装。未执行第三方包 | 登录、远端连通、首次调用、旧线程恢复及预装软件包 |
| ZCode 0.18.4 | 源码核对 mcp.servers 和兼容 mcpServers 的覆盖关系，分开桌面与独立包引导 | 桌面信任、独立包、插件贡献项和实际项目分别回读 |
| OpenCode 1.19.6 | 本地帮助确认交互式 mcp add。按安装版本引导 | 全局与项目来源、登录及 ACP 可见性 |
| DSH 0.3.0-rc.4 | 依据配置声明与原生 MCP 管理入口，保留配置档和 YAML 归属 | 指定 profile 实际加载、ACP 复核 |
| Antigravity 1.6.2 | 临时用户目录运行 agy mcp add 和 list，核对 .gemini/config/mcp_config.json | 统一账号、专用目录与交互端实际加载 |

六个 Git 工作树分别读取本地技能样本，原端变更一处后追加两路，八个标记均与对应目录相符。Linux 单次运行分两轮约 3.94 ms、0.18 ms，包含缓存因素。未启动八个外部模型。独立进程、授权、旧会话热加载与退出 Argus 后的验证待在目标机执行。

相同容器顺序执行 20 次空库打开、快照和关闭，.186 与 .197 平均为 9.94 和 6.27 ms。这个样本只能核对本地存储路径，无法推断桌面启动、已有会话续聊、输入延迟或资源占用变化。

Chromium 的 Mock 界面已操作项目、整窗设置、工具与技能、添加服务、预览确认、复查、技能、切换深色、保存后留在设置并返回。未访问真实第三方工具。Windows 主题、缩放与账号实测单列。

![工具与技能](assets/extensions/tools.png)
