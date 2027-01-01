# BG-01 至 BG-05 · 每个 Bot 一个虚拟项目

## 决策与执行边界

逻辑容器沿用 BotID。跨主对话、跨批次共享该身份，不加入真实项目表。仅收纳由 Bot 批次启动并绑定 TaskID 的子会话。普通侧栏隐藏这些子项，待处理、搜索、工作台、批次和收纳详情保留访问路径。已删除 Bot 的遗留记录仍可找回。新建 Bot 时明确显示原生收纳选项，旧 Bot 默认仅本地。引用和同步的普通会话不改归属。主控不参与。分组不改变项目、执行目录、工具权限、校验和派发角色。

## 协议与持久化

1. BG-01 通过 Bot 批次及成员关系恢复本地归属。SQLite 22 新增 bot_native_containers、bot_native_members，记录 Bot、稳定来源范围、策略、原生 ID、任务与本地会话、核对状态。使用现有 profile 升级备份，避免持久化口令。原生容器按 Bot、产品、已确认的环境身份和必要仓库范围唯一。用户开关跟随 Bot 修订号。禁用不撤回历史。
2. BG-02 Codex 在受支持的实验 API 上用 project/create 创建空 roots 的项目，使用稳定幂等键。新建时带 projectId，保留 cwd，回读核对。已有归属按 ID 复用，不根据名称猜测。历史整理限同账号、同目录、未归属且可核验的闲置 Codex 子线程，预览后确认，再核对并用 thread/metadata/update 原地移动。不对已有原生项目的成员做自动覆盖，已有线程续聊不重设项目。
3. BG-03 OpenCode 以实测版本 1.19.6 为首个适配对象。仅在需要时启动经认证的本机服务，按仓库身份创建不执行模型的父节点及带 parentID 的子项。用成员 ID 与实际目录回读核对，ACP 恢复，run 使用原 session 参数。凭据仅存进程，服务退出即释放。组织失败不重发业务输入，原生创建回执不明确时先核对。父会话及已绑定项不重复导入。
4. BG-04 DSH 两个实测版按 cwd 列出，未提供独立组。Antigravity 普通 CLI 支持项目，但 ACP 登录环境尚未验证，禁止以 fork 替代归属。ZCode 的分组是桌面 Host 能力，独立 CLI 的 workspaceKey 无法分组，保留桌面专库。按来源显示本地、原生项目、父会话、专库及待核对，原生最近视图仍可能列出成员。共享 UI 保留 Mock 独立数据。
5. BG-05 验证混合来源、两个 Bot、50 项、并发 3 的本地归属，独立检查真实协议和重启恢复。区分本地样本、回环服务、桌面视觉和授权账号验证。删除 Bot 不删除原生容器或会话。同步和续聊继续走已有核对链路。

## 实测依据
Codex 0.179.0 原生项目及目录可独立指定。OpenCode 1.19.6 同仓跨工作树的三个子项复用一个父节点，独立 ACP 可恢复同一 ID。DSH 0.3.0-rc.4 与 0.4.0-rc.2、ZCode 4.2.0 独立运行时均验证目录筛选及回环续聊。Antigravity 1.6.2 已核对握手和参数，Google 登录后实际归属仍待核实。参见 [Google 项目](https://antigravity.google/docs/projects/)、[OpenCode](https://opencode.ai/docs/server/) 与 [ZCode 组织职责](https://github.com/zai-org/ZCode/blob/82a618d43999f50b22115cfba5d602ec2c6b9e8b/packages/services/src/task-groups/CONTRACT.md)。
