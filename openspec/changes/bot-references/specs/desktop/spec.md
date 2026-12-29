## MODIFIED Requirements

### Requirement: 我的 Bot 打开引用
桌面 SHALL 仅在用户主动点击时打开可核对的引用。
#### Scenario: 主对话内阅读与返回
- **WHEN** 点击已保存的代码链接或路径
- **THEN** 从 Bot 项目只读预览、定位行号，保留复制及原对话草稿
#### Scenario: 核对有来源的结论
- **WHEN** 点击回执或总结中的文件
- **THEN** 读取对应子任务工作区，多来源先选择，关闭返回原总结
#### Scenario: 外部应用
- **WHEN** 点击 HTTP(S)、本机服务地址或 Markdown 文件
- **THEN** 按通用打开设置启动外部程序，不创建内置浏览器
