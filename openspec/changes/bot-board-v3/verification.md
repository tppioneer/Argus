# WB-13 · Windows 0.6.0.184 验收记录

## 自动化与数据

- 在隔离目录运行 `npm ci`、`npm run verify`。计划校验通过，32 个前端主流程用例通过，13 个连续契约事件回放一致。Vite 提示部分产物超过 500 kB。
- `go test -mod=readonly -count=1 ./...` 通过。SQLite 升级至 18，六段对话按有效活动排序，历史请求仍可达。旧对话有新消息时，新排名和仍在查看的对话分别返回。
- 交叉编译 Windows amd64 production 成功。另以 argus_capture 构建验证专用数据，六段主对话返回五段摘要，首段五张卡，跨段待办含历史工单。正式构建不包含截图用绑定。
- Windows 工作流在 `--boards-direct` 末尾运行独立的 Bot 台面操作。产物为 `Argus-Windows-captures` 下的 `wb-bot-*.png`。实际结论以对应提交的 Actions 记录为准。

## 前端走查

Linux Chromium 1580 × 926 运行 LiveWorkspace，模拟 Wails 调用，台面数据来自隔离 SQLite 上实际 Go 接口的分阶段回放。以下截图记录交互和排版，未连接真实模型，未验证真实账号派发。

1. 创建提示和 Bot 台面标识可见。六段共 42 个子会话，首页只计最近五段的 38 个，未派发的一段显示空态。[切换菜单](../../../docs/evidence/wb-13/03-menu.png)
2. 橙色入口列出其他主对话的三项待回复，能直达第六段。「查看全部对话」返回 Bot 历史抽屉。[待回复](../../../docs/evidence/wb-13/04-wait.png)
3. 历史工单完成后回到前五，原第五段仍显示六张卡和范围外标记。进入登录排查主控后切换到追加任务后的数据，再返回同段，三张卡变为四张。[排名变化](../../../docs/evidence/wb-13/07-refresh.png)
4. 切换到回归巡检后，24 个子会话按状态显示，20 个完成，3 个执行中，1 个等待回复。[深色聚合](../../../docs/evidence/wb-13/12-dark.png)
