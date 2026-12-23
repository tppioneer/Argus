## Why

#35 的并发数面板在右边缘被裁切，父菜单混排按钮的文字、箭头与悬停范围也不一致。仅修复该页面无法覆盖同类浮层。

## What Changes

统一 Windows 公共下拉及自定义父菜单的定位与行布局。保留随正文展开的审批和来源列表。更新全局准则并提供实际客户端运行图。

## Capabilities

### New Capabilities

- `windows-menus`: 视口定位、嵌套、同组行和键盘交互。

## Impact

React、CSS、Windows WebView2 主流程与文档。无持久化、权限或 Wails 契约变更。
