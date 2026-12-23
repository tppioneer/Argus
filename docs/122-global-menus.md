# FIX-35 · Windows 0.6.0.131 菜单验收

[问题 #35](https://github.com/tppioneer/Argus/issues/35) · [全局 UI 设计准则](04-frontend.md#menu-guidelines) · [OpenSpec](../openspec/changes/align-windows-menus/tasks.md) · [Windows 体验版](https://github.com/tppioneer/Argus/releases/tag/v0.6.0.131)

## 现象与修复

原本只有 floating 执行窗口限位，inline 在右侧仍从左边起排，below 根据整窗高度翻转。Bot 父菜单混用图标、普通按钮和下拉控件，无法对齐。现统一测量触发项、浮层和可见视口，并删除页面方向覆盖。原有 50 处调用按布局核对如下。

| 调用 | 范围 | 修复后 |
| --- | --- | --- |
| inline 40 处 | Bot、设置、会话、归档、Git 及其他页面 | 37 处统一浮层，核对来源两处与审批验证范围一处保持正文布局 |
| below 5 处 | 项目、本机 Agent、模型、Bot 权限与任务执行者 | 统一浮层 |
| floating 5 处 | 侧栏项目与会话、Agent、分配模型、Bot 演练 | 统一浮层 |
| 自定义父菜单 | 我的 Bot → 更多操作 | 单独跟随「…」，并发数再以本行按钮为锚点 |

设置的分区导航和待答选项是正文控件。未改变这些控件、原生选择目录窗口、业务授权或调度。

## 验证范围

- 本地 Chromium 使用实际 React 组件和模拟数据。1220 × 800 视口、设备比例 1.5 下，Bot 三行实测均为 172 × 36 CSS px，文字左边均为 1049 px。并发菜单右边与触发项右边均为 1185 px，间距 6 px。End 和 Enter 选择并发 8 后正常回显，Esc 逐层退出。
- 使用同一公共组件检查视口四角、带裁切的滚动容器、中部触发项、混合图标、长文本、禁用项和模态对话框。缩小到 360 × 312 时菜单向上限高，仍能到达最后一项。恢复大小并滚动后位置跟随。设备比例模拟与现场更改 Windows 系统 DPI 分开记录。
- Windows 流程在真实 WebView2 检查有无回收空间的行宽、行高和文字起点，核对并发菜单向左下展开、八个选项、End、Esc、鼠标选择与回显。使用隔离目录和受控响应。以下图片来自该版的发布流水线，发布成功后可访问。50 处为静态复查范围，自动化覆盖代表性入口。

## Windows 运行截图

[两行菜单][empty] · [三行菜单][actions] · [并发子菜单][concurrency] · [设置弹窗][settings] · [模型选择][model] · [操作上限][scope] · [侧栏菜单][side]

[empty]: https://github.com/tppioneer/Argus/releases/download/v0.6.0.131/bot-actions-empty.png
[actions]: https://github.com/tppioneer/Argus/releases/download/v0.6.0.131/bot-actions.png
[concurrency]: https://github.com/tppioneer/Argus/releases/download/v0.6.0.131/Windows.png
[settings]: https://github.com/tppioneer/Argus/releases/download/v0.6.0.131/general.png
[model]: https://github.com/tppioneer/Argus/releases/download/v0.6.0.131/model-menu.png
[scope]: https://github.com/tppioneer/Argus/releases/download/v0.6.0.131/scope-menu.png
[side]: https://github.com/tppioneer/Argus/releases/download/v0.6.0.131/side-menu.png
