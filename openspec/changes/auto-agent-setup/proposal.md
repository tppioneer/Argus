## Why
AG-23 在 Windows agy 1.6.2 上已有统一 Google 登录、模型清单和 ACP 会话能力，仍需在界面手动准备并重新检测。原检测把配置、账号和模型失败混在一起。

## What Changes
- 真实接入检测中自动初始化专用配置，取消手动准备入口及其宿主调用。
- 复用已有登录，区分授权、配置、握手、超时、模型。明确缺少授权时才提供登录动作。
- 共享检测状态和重试，优先使用 ACP 模型，按需补充 CLI 清单。

## Capabilities
### New Capabilities
- agent-setup: 专用配置初始化、账号判断及模型就绪。

## Impact
沿用 ScanAgent、InspectAgent 和 Installation。只启用 Antigravity 适配器的自动配置。无数据库迁移，不更改其他产品登录策略和历史存储。
