# Argus 事件生产者 v1

在本目录用 Windows PowerShell 7 构建两个样本。托管样本需要 Go。正式插件由接入方审查、分发并提供 SHA-256。仅安装信任的程序，权限说明来自插件自身，进程可访问 Windows 用户资源。

~~~powershell
go build -o producer.exe main.go
Compress-Archive -Path manifest.json,producer.exe -DestinationPath managed.zip
New-Item -ItemType Directory bridge
$m = Get-Content manifest.json -Raw | ConvertFrom-Json
$m.ID = 'example.bridge'
$m.Name = 'IM bridge'
$m.Runtime = 'bridge'
$m.Entry = ''
$m | ConvertTo-Json | Set-Content bridge/manifest.json -Encoding utf8
Compress-Archive -Path bridge/manifest.json -DestinationPath bridge.zip
Get-FileHash managed.zip,bridge.zip
~~~

在设置 → 工具与技能 → 事件源，粘贴本机 ZIP 路径，核对清单、信任并安装，再启用观察。托管样本启动后投递一条静态消息。外挂样本点「生成本机配对文件」，复制文件路径，使用当前用户执行以下命令。

~~~powershell
./bridge.ps1 -PairFile "C:\实际目录\pair.bin"
~~~

首次应收到 accepted，重复同一消息返回 duplicate 和同一 receipt。重启、停用和重新配对使旧令牌失效。配对文件绑定当前 Windows 用户，不能分享。无登录凭据或企业地址写入样例。

## 对接约定

- 托管程序按行交换 UTF-8 JSON-RPC 2.0。15 秒内答复 initialize，声明 protocol 1，使用有 ID 的 event 请求上报，收到相同 ID 的 result 后标记完成。可调用 health。标准输出只写协议数据。停用时宿主结束进程树。
- 外挂通过本机配对地址 POST 同一事件 JSON，使用 Bearer 请求头，不跟随重定向。每条消息不超过 128 KiB。非成功应保留本地待投递记录，配对过期先更新配对。
- 必填 eventId、revision、type、resource、summary。事件 ID 应含来源内稳定命名空间，编辑改变修订。附加 actor、occurredAt、threadId、parent、evidence 数组及 repo、branch、target、sha、status。只传获准的最小摘要。不要传账号密码、完整聊天历史和可执行命令。
- 由宿主确定实例和账号。投递权限不含创建任务或批准操作。处理方保留原始消息与回复链。确认后避免改变同一修订的正文。客户端退出期间由接入方保留待发消息，重连补送。
