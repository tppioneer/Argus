# Argus 开发约定

本仓库交付的是 Windows 桌面 V0.0.1 可运行界面和交互基准。接到具体开发任务后，保留用户已确认的界面与行为，逐步替换示例数据。不要把模拟成功视作真实业务成功。

## 开始改动前

1. 先读 [README](README.md) 和 [模块交接表](docs/HANDOFF.md)。按需求定位到 [原型编号](design/SCREENS.md)，同时打开对应 PNG、[同编号标注](design/specs/README.md)、[设计规范](design/DESIGN.md) 和 [交互约定](design/INTERACTIONS.md) 中的相关章节。
2. 用 `frontend/src/entries` 定位模块，查阅 `frontend/tests/visual/scenes` 中的复现顺序。编号包括前导零、A–K 后缀和 F、S、P、C、H 前缀。07 是项目管理，07A–07G 是同一项目下不同 Agent 的会话状态。
3. 保持现有 Go + Wails v3 + React + TypeScript 架构。仅面向 Windows。浏览器预览仅供开发和回归。设计参考图、便携演示和浏览索引都在 `design`，产品界面不用 PNG 或嵌入原型 HTML 代替组件。

## 修改约定

- 新需求先更新界面设计和验收条件，再用前端 Mock 实现。后端、Agent、Git 与文件系统的真实接入要单独设计与确认。
- 本版常规验证使用从首次启动一直关闭护栏的标准构建。禁止切换、模拟变更配置或执行护栏边界场景。S01–S05、P08 仅核对既有文件与标注。不要将这些状态加入标准版回归。

- 新 UI 用严格 TSX。检查 `frontend/src/components/ui`、`components/shell` 和 `/catalog.html` 是否已有合适实现。现有页面保留了一些专用控件，抽取共用实现时核对焦点、尺寸与选中态。
- 设计变量只改 `design/tokens.json`，再在 `frontend` 运行 `npm run tokens`。不手改生成的 `src/styles/tokens.css`。多个入口的全局 CSS 有顺序依赖，局部样式限定在所属模块或组件中。
- 更新演练说明先改 `design/SCREENS.md`，编号、标题等基础数据在 `design/screens.json`。按[标注说明](design/specs/README.md)维护同编号的参考文件，运行 `npm run gallery` 同步索引。参考 PNG 是确认稿，除非用户确认新版设计，不覆盖原图、不提高容差、不裁掉差异区域。变更图集数量时同时更新图集生成、视觉回归的完整性断言和相应场景。
- 浏览器示例与实际系统分开。需要接入真实能力时，为对应场景增加服务边界并让测试仍可注入确定性数据。Wails 的平台调用集中在 `frontend/src/services`。密钥、令牌和模型凭据不进入页面代码、本地存储、样例和日志。
- 维持用户选择的产品边界。历史默认折叠，移入项目列表后仍保留 Agent 来源。区分导入索引和原生会话。模型按在用会话数分配，平局轮询，不提供手填 QPS。保留独立、团队和并行对比入口。Bot 承接批量对话，创建时选择宿主，高级选项管理 MCP 和提示词，首页编辑示例，对话时选择项目及子 Agent。
- 左下角统一使用「设置」。Agent 接入、模型目录和轮询池都在「Agent 与模型」中。主界面不设独立 Agent 中心或全局快捷键。保留控件的键盘操作和图集导航。
- 聊天输入沿用 `components/chat/enterToSend.ts`，Enter 发送，Shift + Enter 换行。输入法选词、只读和阻塞状态必须单独验证。保留消息内预览。按 [对话主窗口](docs/CHAT.md) 的规则，网页和 Markdown 交给外部应用。会话代码仅用本次会话提供的内容在右侧只读预览，不导入文件，不执行脚本。
- 在 21、26、H01 和 H02 中复用同一套悬浮球、交接和提交组件。交接保留原会话，草稿、审批与已下发的提交指令不转交。快捷提交只向当前会话发提示词，文件归属与提交说明交给 Agent 处理。
- 阻塞请求仅挂起关联会话。后台任务不抢焦点。审批绑定会话、请求及当前方案版本。对已变化的方案重新确认。只读分析和已批准写入分开。回收前重新校验所有权、锁、脏文件、合并和共享状态。演示程序不得操作真实仓库。

## 验证与汇报

首次在 `frontend` 执行 `npm ci` 和 `npm run browser:install`。常用命令如下。

```powershell
npm test
npm run build
npm run test:ui
npm run visual -- --id 07A,07B --save
```

改动窗口、全局样式、公共组件或打包配置时跑 `npm run verify`。确认新构建已生成，单独执行 `visual` 读取的是 `dist`。从工程根目录运行 `node scripts/windows/window-contract.mjs` 和 `node scripts/windows/open-contract.mjs` 检查模拟窗口和外部应用调用。改动 Go 宿主还要按 [Windows 手册](docs/WINDOWS.md) 构建、检查窗口与 DPI。像素结果须说明渲染环境，Windows 机器的字形差异需单独核对。

提交结果时列出涉及的画面编号、行为和测试结果。把模拟验证、交叉编译和 Windows 实机测试分开说明。不要提交 node_modules、dist、本地测试输出、用户数据或可执行文件。
