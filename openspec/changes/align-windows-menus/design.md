## Context

现有 inline、below 和 floating 的尺寸与偏移分散在页面样式。Bot 菜单在标题栏内，设置与核对页位于 dialog 内，输入区与侧栏存在滚动裁切。

## Goals / Non-Goals

菜单内容和选择语义保持一致。定位按实际可用视口计算，嵌套菜单各自定位。正文列表继续参与排版，不改变产品数据。

## Decisions

使用浏览器顶层浮层保持原 DOM 层次和主题，统一测量触发控件、自然面板与可见视口。先选对齐边与方向，再限宽高和坐标。安全边距 8 CSS px，间距 6 CSS px。选中与图标槽保留固定空间。Esc 逐层退出，滚动只移动当前菜单的可见选项。

## Risks / Trade-offs

WebView2 的顶层堆叠与模态框需在实际窗口核验。旧内核保留 fixed 退路。优先支持当前 Windows WebView2。
