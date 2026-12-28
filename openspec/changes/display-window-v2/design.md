# UI-DISPLAY-01 · Windows 0.6.0.167

## 边界与持久化
通过既有 profile.Upgrade 将 argus.db 升至 v4，沿用升级前快照。display_settings 保存唯一一份用户偏好与独立的窗口位置列。LocalData.LoadDisplay() / SaveDisplay(value) 的 JSON 为 `{"style":"balanced","zoom":100,"rail":0,"open":"last","width":1440,"height":900}`。style 取 compact、balanced、large，rail 为 0（自动）或 200–420，open 取 last、fixed、max。width、height 是指定尺寸草稿。前端无权写入宿主位置。独立存取避免工作区快照、主题和 Agent 保存覆盖显示偏好。Vite 预览仅使用本地模拟存储。

## 前端
用 React 共享状态驱动 DesktopFrame 和 SettingsFrame。显示与窗口页位于常规和通知之间。阅读预设通过局部字体变量统一段落、列表、标题、表格、代码与引用。保留主题与来源标注。设置草稿即时预览，取消或离开未保存的窗口还原。拖动只在释放时保存，Home 或双击恢复自动。默认栏宽 266，保留窄窗自适应和 64 折叠态。界面缩放仅作用于工作区，按实际倍率换算标题栏与拖动坐标，保留窗口操作区。Wails 3.1 无边框 SetZoom 下限为 1，故不用原生缩小。

## 宿主
使用 Wails 的逻辑坐标和工作区。记录常态尺寸、相对工作区位置、显示器标识和最大化状态，独立于设置保存。正常关闭落库，不写最小化尺寸。恢复时优先原显示器，否则回到主屏。指定尺寸和首次打开居中，最大化使用原生窗口状态。新的启动选择在下次启动应用。保持应用单实例和既有窗口生命周期。

## 验证
只覆盖主流程。SQLite 升级、保存重开、Windows 安装升级、真实与 Mock 共享设置、三档消息、四档缩放、拖动复位和启动尺寸。保留 Windows WebView2 截图并标明模拟数据。混合 DPI 的物理多屏体验留作单独实机确认。
