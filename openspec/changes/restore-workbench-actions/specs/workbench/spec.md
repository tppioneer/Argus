## ADDED Requirements

### Requirement: Confirm local project creation
Argus SHALL 在本机项目加号显示六图标、名称及必填本地目录，选择器取消保留草稿，关闭表单不创建。

#### Scenario: 自定义名称创建
- **WHEN** 用户填写名称、选图标和目录并点击创建
- **THEN** 侧栏显示自定义名称与图标，重启仍保持目录关联

### Requirement: Compose attachments and organize sessions
Argus SHALL 仅展示单个 Agent，允许选择、拖入文件和粘贴图片，支持预览、移除及随消息发送。侧栏悬停菜单和右键应与顶部共用置顶、重命名、移动和归档操作。

#### Scenario: 添加附件
- **WHEN** 用户向已有草稿追加文件、粘贴截图并移除其中一项
- **THEN** 文字与剩余附件保留到显式发送并由同一轮次接收

#### Scenario: 同名会话操作
- **WHEN** 第一条会话打开，用户右键第二条并确认归档
- **THEN** 只有第二条从侧栏消失，侧栏无归档占位，归档与回收可查阅和恢复该会话
