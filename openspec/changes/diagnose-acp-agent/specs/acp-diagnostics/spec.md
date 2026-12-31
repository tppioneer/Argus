## ADDED Requirements

### Requirement: 静态检测
程序 SHALL 默认只执行 ACP v1 初始化，展示身份核验及会话、模型输入和 MCP 声明。

#### Scenario: 在内网首次运行
- **WHEN** 用户选定受信任的 EXE 与参数并启动静态检测
- **THEN** 只发送 initialize，不创建会话、不发推理请求，不将登录或 MCP 可用性标为实测

### Requirement: 主动验证
程序 SHALL 经单独确认后在临时目录验证文本、流式事件、历史及跨进程恢复。

#### Scenario: 跨进程续聊
- **WHEN** 用户同意主动测试且服务支持恢复
- **THEN** 首条消息结束并回收第一进程后，第二进程恢复相同会话，独立记录短码回忆和多段响应，最多发送两条消息

#### Scenario: 可选模型切换
- **WHEN** 用户另选目标模型且会话暴露可切换模型
- **THEN** 限定测试线程，分别报告切换回执与复原结果，不增加推理请求

### Requirement: 脱敏交付
程序 SHALL 支持导出白名单 JSON，保留阶段证据、耗时及建议所需的固定代码。

#### Scenario: 分享结果
- **WHEN** 用户检查并另存报告
- **THEN** 文件不含原生标识、模型名、路径、参数、账号、会话 ID、原始错误、请求或消息，不上传

### Requirement: 独立交付
维护者 SHALL 提供独立 Windows x64 下载包与校验和。

#### Scenario: 隔离使用
- **WHEN** 在安装了 WebView2 的 Windows 上解压运行
- **THEN** 无需 Argus、Go 或 Node 环境即可运行诊断器，目标 Agent 的运行环境由本机提供
