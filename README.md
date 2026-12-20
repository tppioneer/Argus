# Argus · Windows 客户端

**当前进度为 V0.1.0-mock.0，已完成开发设计、可执行的接口 Mock 和 Go + SQLite 存储服务。** 当前会话负责全部需求的实现和验证。桌面工作台从 T01 开始，尚未发布可安装程序。

首版只围绕一个工作过程。用户选择本机 Codex 和项目，提出问题，回答追问，在原会话查看分析报告。用户决定是否修改，并单独决定是否运行验证命令。最后查看差异、代码和测试结果。界面偏好和本地记录采用 SQLite。Agent、仓库与命令使用模拟数据。

## 开发入口

[下载可编辑的 Excel 计划表](docs/Argus-V0.1-Plan.xlsx) · 对应 V0.1.0-mock.0，含工单状态、验收记录、需求与设计映射。后续变更以本目录中的 Markdown 文档为准。

| 开发材料 | 内容 |
| --- | --- |
| [01 · 需求与验收](docs/01-requirements.md) | R01–R12 与 31 条验收案例，区分提问、审批和单次命令授权 |
| [02 · 版本与工单](docs/02-roadmap.md) | 两轮、四个可验收增量、22 张顺序工单。后续版本至 V1.0 |
| [03 · 软件设计](docs/03-architecture.md) | 进程边界、实体身份、状态机、时序、幂等与重连 |
| [04 · 前端设计](docs/04-frontend.md) | Windows 客户区、组件、交互和键盘、冻结标注与新增状态 |
| [05 · 接口契约](docs/05-contract.md) | 3 个方法、9 种命令、2 种事件、错误与恢复策略 |
| [06 · 设计基线与分支](docs/06-baseline.md) | 固定提交与只读参考目录，开发和更新约定 |
| [07 · SQLite 与本地目录](docs/07-storage.md) | 用户目录、8 张表、1 个待处理视图、4 个宿主方法和迁移 |
| [159 个原型的版本归属](docs/screen-map.md) | 首版参考 39 个画面的局部，其余功能按依赖分期 |
| [接口类型](frontend/src/contracts/argus.ts) · [示例记录](frontend/examples/walkthrough.json) | 可直接联调用的命令、回执、事件与最终快照 |

## 运行开发样例

Windows PowerShell，Node.js 22.14 以上和 Go 1.26 以上。在仓库根目录执行。

```powershell
go mod download
go mod verify
go test -mod=readonly -count=1 ./...
cd frontend
npm.cmd ci
npm.cmd run verify
npm.cmd run demo
```

`verify` 编译严格 TypeScript，运行内存服务和同步器用例，并与已存的 JSON 示例逐项比对。`demo` 在终端回放一条完整的模拟流程，无需 Codex、Go 或真实仓库。看到「2 项测试通过（模拟）」代表示例中的验证输出，工程自身的测试结果以 `verify` 为准。

Windows 目标架构为 Go + Wails v3、WebView2、React 和 TypeScript。Go 服务默认使用 `%USERPROFILE%\.argus\db\argus.db` 和 `%USERPROFILE%\.argus\log\argus.log`，主流程测试使用临时用户目录。尚未挂载桌面宿主，未接入模型服务、真实凭据或 Git 执行。设计图保留在 [design-v0.0.1](https://github.com/tppioneer/Argus/tree/design-v0.0.1)，本分支不包含原型图和便携演示。
