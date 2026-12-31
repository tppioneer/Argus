# ACP 诊断工具维护约定

- 仅在 acp-diagnostics 维护本工具。保留独立构建、脱敏报告和原有静态检测与主动验证的区分。不要将此分支合并到客户端 main。
- 变更前先阅读 [OpenSpec](openspec/changes/diagnose-acp-agent/) 和[现场说明](docs/154-acp-diagnostics.md)。不得提交真实凭据、企业配置、现场报告或构建产物。
- 单元测试仅验证主流程，禁止边界与护栏场景测试。按 README 验证，分别记录模拟结果和现场验证结果。
