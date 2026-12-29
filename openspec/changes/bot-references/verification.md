# BV5-18 · Windows .186 验收记录

- SQLite + Git 主流程。TestTaskWorkspace 在主仓和实际隔离工作树内保留同名的 sum.js，分别写入 1、2 两个不同的返回值。保存 Bot 对话、汇总及证据。点击主对话引用得到主仓原文，回执和总结返回工作树版本，三个入口均定位至第 1 行。
- 前端实际运行，宿主采用模拟数据。依次点击主对话中的 Markdown 代码链接、回执中的行内代码路径、含两个来源的总结。查看右栏第 4 行、放大、还原并关闭，从来源弹窗选择第二项，记录的请求均携带对应消息及分区。另点击文档和网页，确认分别调用打开接口。未在真实用户机器启动 VS Code 或浏览器。
- [右侧预览](../../../docs/evidence/bot-references/preview.png) · [多来源选择](../../../docs/evidence/bot-references/select.png)
- 实际打开代码读取工作区当前版本，不提供历史文件快照。无法核对旧回执归属时提示回到来源会话。流式文字在保存完成后提供打开动作。
- npm ci、npm run verify（32 项通过，13 个契约事件一致）、go test -mod=readonly -count=1 ./... 和 Windows amd64 生产构建均通过。Windows 宿主和发布结果见该提交的 Actions。
