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

## Windows 0.6.0.228 交付记录

- 从「我的 Bot → 更多操作 → 子会话收纳」打开原子会话。普通侧栏不列出已归组的任务，手动置顶例外。取消置顶后仍在 Bot 内。原生项目与父会话按来源单独绑定，Argus 只显示一个逻辑入口。
- TestBotGroupMembers 用三路本地生产者模拟两个同名 Bot、四批、五款来源、50 个子任务。SQLite 重开后各 25 项，50 个原线程 ID、目录、所有者和搜索记录一致。TestLiveProfileUpgradeAndRestore 复核历史子项本地归属、原线程及升级备份。该数据量验证不代表 50 次真实模型执行。
- Codex 0.179.0 的 TestCodexWorkerTools 和 TestCodexOrganizeWorker 分别经过自动建组与旧成员预览、确认、整理。关闭原进程后重新打开真实 App Server，调用 thread/resume，核对 thread ID、project ID 和工作树目录。恢复请求不传 projectId。另一次直接协议核对中，同一个 project/create 键重复请求返回同一个项目。
- TestOpenCodeWorker 在 1.19.6 真实服务上验证临时本机鉴权、父子 ID、工作树目录、ACP 工具执行及同一子线程追问。父节点不接收提示词。限定已验版本，保留其他版本原有执行方式。组织服务禁用项目配置，创建回执不明时按已存标识核对，不重复提交任务。
- 上述模型使用本机回环响应，工程文件操作、协议、Git 和数据库均为实际执行。前端 npm run verify 通过 37 项及契约回放，Go 主流程和 Windows x64 交叉构建通过。Windows WebView2 入口截图由发布流水线的 codex-bot-groups 采集。未验证五家原生桌面最近列表的呈现或企业账号，未更改用户外部项目。
