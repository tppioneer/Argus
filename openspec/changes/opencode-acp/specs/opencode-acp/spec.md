## ADDED Requirements

### Requirement: OpenCode 新会话与旧线程并存
Argus SHALL 会话菜单区分 OpenCode ACP 与兼容模式。按指定相对路径只读附上一份源码，队列、停止、恢复和待处理沿用当前会话。

#### Scenario: OpenCode 新会话与旧线程并存
- **WHEN** 在临时目录用官方 OpenCode 连接本机固定响应服务，交接、发送、附加文件、排队、停止和重开
- **THEN** 新通道可延续原线程且来源关联可追溯。未核准的本机配置不随工作目录带入。
