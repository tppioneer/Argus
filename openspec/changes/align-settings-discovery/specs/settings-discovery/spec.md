## ADDED Requirements

### Requirement: 统一 Windows 设置
Argus SHALL 在两种工作区使用同一套设置布局和主题控件，真实操作沿用宿主能力。

#### Scenario: 在 2K 桌面使用常规设置
- **WHEN** 用户切换外观并选择浏览器和 Markdown 应用
- **THEN** 内容不出现横向滚动，菜单在可视区，取消与完成始终可见，取消时恢复主题

### Requirement: 本机 Codex 发现
Argus SHALL 将全局安装选择与会话固定的执行程序解耦，展示实际路径、来源、版本和能力。

#### Scenario: 用户在设置选择本机安装
- **WHEN** 用户打开 Agent 与模型，重新检测或用系统文件选择器指定可信的 npm 入口
- **THEN** 探测原生 Codex CLI 的版本和协议，保留用户指定路径用于新会话，已有会话仍绑定原程序
