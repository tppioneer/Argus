## Why

只安装 Windows ZCode 桌面版时，Argus 按 CLI 入口查找会漏报。用户在桌面已配置两款自定义模型，期望在两个客户端往返同一项目和会话。

## What Changes

- 复用桌面内置运行时、配置与原生会话库，保留 CLI 和手动选源。
- 普通对话按原生 ID 续聊，按会话控制占用。Bot 与探测不写个人会话库。
- ZC-02 至 ZC-07 合并发布一次 Windows 体验版。

## Capabilities

### New Capabilities

- `zcode-desktop` 发现、配置、原生读写与隔离。

## Impact

影响 Windows 发现器、ZCode 适配器、项目同步、设置和安装引导。沿用现有绑定表和聊天命令。
