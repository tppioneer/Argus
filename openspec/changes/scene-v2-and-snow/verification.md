# SCENE-03 · Windows .215 验收

## 自动化主流程校验

- `frontend`: `npm ci` 与 `npm run verify` 通过（计划检查、TypeScript 严格编译、Vite 打包、36/36 主流程测试与契约回放一致，覆盖 `christmas.zip` v2 与 `minimal.zip` v1 清单归一化校验）。
- `frontend`: `npm run verify:recovery -- --display` 通过（20 项多分辨率/缩放视口及高对比度模式检查全部通过）。
- `frontend`: `npm run verify:recovery` 通过。
- Go 测试与 Windows 安装包/便携包构建、WebView2 及 Codex 联验由 GitHub Actions `contracts.yml` 在 `windows-latest` 执行并核对 Pre-release 四份附件。

## 实机浏览器界面与层叠核验（Edge 1560×880 @ 2x + 1000×600）

- **兼容性与预览**：在设置常规页导入 `minimal.zip`（v1），预览正常显示 `预览 · Argus · 1.0.0` 并可正常移除；选择内置「圣诞雪景」（v2），预览显示 `预览 · Argus · 2.0.0`，保存后生效，1000×600 紧凑窗口下主题装扮仍独立位于配色单选组下方，勾选「减少动态效果」后正常静止。
- **层叠顺序实测**：`.conversation` 计算样式 `isolation: isolate`，`canvas.argus-scene` 计算样式 `z-index: -1`、`pointer-events: none`；在用户消息气泡与 Agent 回复区块中心点调用 `document.elementsFromPoint` 验证两者均严格位于画布之上，圣诞老人雪橇划过时不会从正文框正面飞过。
- **深浅双模式与天际划过实拍**：
  - [深色会话实拍](../../../docs/evidence/scene-03/dark.png) · [浅色会话实拍](../../../docs/evidence/scene-03/light.png) · [圣诞老人正文底层划过实拍](../../../docs/evidence/scene-03/santa-behind.png)
