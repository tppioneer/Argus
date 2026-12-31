# UI-07 · 桌面会话输入验收

开发基线为 Windows 0.6.0.218（f4aeb3b），本分支版本为 0.6.0.219。

## Chromium 模拟工作区

- 在 1340 × 836 浅色及深色窗口检查新建会话。输入框宽 768px，浮层宽 286px，图标栏宽 54px。
- 打开「设置 → Agent 与模型 → Codex 详情」，两行初始强度均显示「默认」。将 GPT-5.4 设为「高」，保存并返回工作区。输入框显示「高」。点选七档滑条的低档，拖动到 Ultra，恢复后回到「高」。
- 接入模拟 OpenCode，使用左侧图标切换。自动轮询隐藏滑条。选择模拟 DeepSeek V3.2 后显示「思考模式」，Home 与 End 分别选中关闭和开启。模拟档位仅用于验证交互。
- 运行中按 Enter 连续排队两条消息，编辑第一条并保存，分别验证 Alt + ↑ 和鼠标拖动移动第二条，将调整后的首条立即引导，确认模拟回复引用了对应内容。另在 Agent 详情切换至「立即引导」，新建会话运行中按 Enter 发送，确认引导进入当前轮次。
- `npm run verify:recovery -- --display` 完成 20 项窗口尺寸和显示比例检查。

- `npm run verify:preview -- --continuity` 通过。用 Tab 经过模型选择器进入待处理，按 Esc 返回原草稿，确认焦点、反向选区及阅读位置保留。

## Go 宿主与构建

- `TestComposerModelPreferencesAndQueue` 使用临时 SQLite 工作目录，保存产品偏好、重开服务、按 AUTO 分配模型。通过 Dispatch 排队、编辑、排序，回读数据库核对队列身份、顺序和正文，检查轮次请求中的实际思考档位。
- 前端 `npm run verify` 通过，37 项测试通过，13 个连续事件契约回放一致。仓库根目录 `go test -mod=readonly -count=1 ./...` 通过。
- 当前环境为 Linux。Windows Wails 窗口、原生 Agent 实际应答及安装包仍需 Windows 端验收。
