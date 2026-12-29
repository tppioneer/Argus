# UI-06 · Windows 0.6.0.173 验证

## 主流程

- 前端 npm ci、npm run verify。32 项主流程测试及 13 个契约事件。浏览器检查新建、已有会话、轮询偏好选择和原生档位菜单。
- Go 主流程 go test -mod=readonly -count=1 ./...。TestConversationProgress 覆盖固定模型与上下文事件，TestAutomaticQueuedEffort 覆盖自动分配后的排队偏好。Windows amd64 production 交叉构建。
- 隔离目录中使用 Codex CLI 0.172.0 和 0.179.0 各运行一次回环协议探针。自动轮询候选 GPT-5.5，接收端实际读到 high，客户端收到最近用量 1,800 和容量 258,400。0.179.0 返回的 gpt-6.3-astra 档位依次为 low、medium、high、xhigh、max、ultra、persistent。0.179.0 另跑 TestCodexConversation 完整流程。

## 原生窗口验收

GitHub Actions 的 live-conversation 矩阵使用临时用户目录、真实 Windows 客户端、WebView2 和指定 CLI。以对应提交的工作流结果及 Argus-Codex-conversation 附件为准。

| 截图 | 操作与预期 |
| --- | --- |
| codex-context-waiting | 回到配置模型，显示默认和上下文 -- |
| codex-effort-auto | 在轮询模式选高，重新展开菜单查看各档支持数 |
| codex-effort-native | 有 gpt-6.3-astra 时展开该模型原生档位 |
| codex-queued | 完成引导和排队后，检查上下文占比和会话快照 |

回环服务给出样例用量 46,512 tokens，容量取自 CLI。产品未内置这些数值。此流程不验证线上计费、订阅或账号的可用档位。按 REL-01 从同一提交自动发布未签名体验版。

首次 Windows 截图发现新建页不可选的「默认」被压缩。原因为共用下拉框将带 hint 的选项套用了 Agent 选择器的宽度规则。改用普通选项说明，并在取图前同时核对文本与可见宽度。首次构建在发布前撤下，修订提交重新运行完整工作流。

Windows 待处理键盘流程暴露出不可用的推理入口仍能获得焦点。已将无档位的默认选项设为禁用，保留文字和悬停说明。使用原 continuity 脚本在 Chromium 复现并复测，关闭待处理后焦点返回输入框，滚动位置 65 和反向选区 11–16 保持不变。
