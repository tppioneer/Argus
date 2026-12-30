# 工具与技能 · 实施与联验

[需求与范围](145-agent-tools-review.md) · [验收矩阵](../openspec/changes/manage-agent-tools/verification.md) · [版本构建](https://github.com/tppioneer/Argus/actions/workflows/contracts.yml)

以下记录按实现批次维护。每版执行前端 verify、Go 主流程与 OpenSpec 严格检查。Windows 构建由对应提交的 Actions 核实，原生客户端和外部账号证据另记。

## EXT-01 · 核对五款 Agent 原生扩展能力 · [0.6.0.187](release-notes/0.6.0.187.md)

按安装实例、通道和范围识别配置与技能根，增加按需核对命令能力的宿主接口。避免将协议握手或新版文档当作本机安装能力。

ListToolTargets(projectID) 静态发现，CheckToolTarget(projectID, targetID) 仅在临时目录用固定参数查版本和帮助。样例为用户范围 codex → config.toml、.agents/skills。Go 临时用户及项目覆盖六条通道。Linux CLI 取证包括 Codex 0.179.0 的 mcp add/get/list 和 plugin marketplace，OpenCode 1.19.6 的 mcp add 与 plugin <module>，ZCode 0.18.4 的 /mcp status，agy 1.6.2 的 mcp 管理及 plugin install，DSH 0.3.0-rc.4 的 profile。CLI 帮助不证明登录、写入或线程可用。Windows 原端待验。
