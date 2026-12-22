# Argus 产品开发约定

- 这里是 Windows 产品线。先读 [需求](docs/01-requirements.md)、[工单](docs/02-roadmap.md)、[软件设计](docs/03-architecture.md)、[前端设计](docs/04-frontend.md) 和[接口契约](docs/05-contract.md)。当前会话负责开发、集成和验证。按 T01–T22 单线推进，以可运行结果和验收记录更新进度。
- 设计版本由 [基线记录](docs/06-baseline.md) 指定。不要合并 viewshot、复制整套原型、把截图当作界面、改写已冻结标签或把设计资料加入产品构建。新需求先核对交互和验收，补充设计后再编码。
- 产品目标为 Go + Wails v3 与 React + 严格 TypeScript。Mock 工作区通过 ArgusPort 注入模拟数据。界面配置与本地恢复使用 Go + SQLite 服务，见[存储设计](docs/07-storage.md)。Mock 工作区不得启动真实 Agent 或访问用户仓库，并持续显示模拟标识。用户已授权 [R01](docs/59-codex-live.md) 在独立的真实工作区接入 Codex App Server，只读文本对话，不执行聊天命令或改仓。
- 输入框普通 Enter 发送，Shift + Enter 换行，保护输入法选词和长按。未决请求只阻塞来源会话，后台不抢焦点。单选、方案审批和命令许可分开，不能凭文件名或当前页面给旧请求答复。切换、重连和重启均不得自动重发。
- 标准环境从首次启动起保持护栏默认关闭。禁止切换、注入或模拟其他护栏配置，禁止护栏场景及边界测试。企业相关图稿只作静态资料。
- **禁止编写或运行边界场景单元测试。** 单元测试仅验证主流程，保持正常输入、常规顺序和一次成功执行。产品设计中的异常说明用于界面与服务行为，不扩写为边界单测。
- 先在 frontend 目录执行 npm ci 和 npm run verify 生成内嵌资源，再在根目录执行 go test -mod=readonly -count=1 ./...。更新契约时同步类型、文档、样例和测试，核实差异后再采纳示例。界面与原生宿主验收须另行记录。不得将模拟状态或编译通过报告成实际业务成功。
- 所有下拉选择统一复用 frontend/src/ui/Dropdown.tsx 和主题变量。保持勾选、悬停、键盘及明暗模式一致，禁止使用原生 select 或单独仿制菜单。
- [REL-01](docs/104-github-releases.md) 起，每个 Windows 工单单独推送一次。同步产品版本、前端版本、设计与验收记录，最后一条提交的标题使用 `工单号 · 摘要 · Windows 四段版本`。CI 通过后核实对应 Pre-release 和四个附件。新安装程序、便携包与现场包只发 GitHub Releases，[历史归档](docs/106-release-archive.md)留在 release-archive，main 不再跟踪 releases 目录。正式版须由产品负责人另行确认。
