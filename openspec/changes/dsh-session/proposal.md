## Why

DSH 可以续接 ACP 会话，却不会替宿主重放完整历史。失败的原生队列也可能保留输入。

## What Changes

本机 Agent 选择 DeepSeek Harness，使用独立 acp profile。项目 Bot 同一批可指定只读执行者，失败且旧输入去向不明时保留待核实。

## Impact

只执行已发现的官方 npm 入口或原生程序。宿主使用独立 DSH_HOME 和补丁禁用工具与重试，每个线程固定目录。已确认停止才能单项重排。
