## Why

Windows 新工作树可能按 Git 配置检出 CRLF。ZCode 4.2.0 的会话协作模式和独立权限字段也分别变化。

## What Changes

保留用户确认的文件内容与命令，并在 ZCode 诊断中按实际权限显示能否只读分析。

## Impact

仅创建任务工作树时识别 Git 换行转换，写前再次精确核对。ZCode 仅在隔离工作目录发送无工具请求，核对 settings.permission.mode 和订阅快照，拒绝原生操作。
