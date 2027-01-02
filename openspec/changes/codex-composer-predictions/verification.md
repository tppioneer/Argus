# INPUT-09 · Windows 0.6.0.251 验收记录

## 本地验证

- 从 .250 主线和原草稿合并开发，保留已发布的 .248 说明。前端 npm ci、npm run verify，37 项测试、13 个连续事件回放。Go 执行 go test -mod=readonly -count=1 ./...。
- 在 Linux x86_64 另设 ARGUS_TEST_CODEX 和 ARGUS_TEST_PREDICTION_OPENCODE，使用 Codex 0.179.0、OpenCode 1.19.6 原生可执行文件，执行 internal/live 下的 TestComposerPrediction 系列、TestComposerModelPreferencesAndQueue 和 TestCodexNativeComposerPrediction。所有模型服务均为本机回环。覆盖习惯摘要、固定模型、兼容 API、独立 Codex、复用正常会话连接以及 OpenCode 原生认证。没有使用用户账号。
- Chromium，1440 × 900 CSS px，应用缩放 100%，浅色设备比例 1，深色设备比例 1.25。Mock 真实设置页使用鼠标和空格执行关、开、关，再开启选择 Codex 和固定模型。开关 39 × 22，圆点 16 × 16，两态左距分别为 3 和 20，上距均为 3，开启右距 3。两个下拉触发器均为 194 px，选项宽 248 px。完成并重新打开后保留开启状态。发送模拟文件问题后显示灰字，Tab 采纳并保留草稿。
- Chromium 单独挂载 Live 的 ProductCenter 和 ReferenceInput，用模拟 Wails 返回候选。两下拉触发器均为 194 px，选项宽 248 px。Esc 忽略，下一轮 Tab 采纳为草稿，输入法开始组词和切换会话分别取消在途请求。桥接参数只有来源会话和回合 ID。

## 限制和待验

- 当前支持 Codex 原生临时线程、OpenCode 1.x 部分原生供应商、OpenCode 与 DeepSeek Harness 的显式兼容 API 配置。环境变量引用、协议、模型映射不明确或依赖外部插件时跳过。没有通过服务商名称猜测计费路径。原生授权是否可用以实际调用为准。
- 最近最多 6 条已发送的用户与助手文字，每条最多 1000 个字符，不加工具输出、文件数据或未发草稿。常见密钥格式匹配时不请求，此检测不能覆盖所有敏感内容。用户开启时应确认所选服务可接收这些信息。
- 资源参考沿用独立 Linux PSS 实验，Codex 复用进程完成 24 和 96 次预测时分别增加 10.78 和 14.83 MiB，OpenCode 单实例完成 24 次后约 477 MiB。产品中 OpenCode 每次退出，实际峰值和启动耗时可能不同。
- 待验 Windows WebView2、系统 DPI、真实订阅和加密凭据、在线预测质量、真实成本与长期资源占用。未以本地合成结果代替这些结论。
