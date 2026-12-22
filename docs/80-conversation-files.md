# GIT-01 · 消息展示与统一设置

Windows x64 0.6.0.53 · [OpenSpec](../openspec/changes/conversation-files/design.md) · [交互依据](64-viewshot-v2-review.md)

UI-20、UI-21 和 C20 规定设置与真实对话使用统一入口，代码预览保留差异位置，网页和 Markdown 交给 Windows。

## 界面

左下设置集中管理常规、模型、接入、通知、项目、个人资料与关于。支持搜索、浅深色预览与撤销。消息按 Markdown 和代码块排版，支持侧栏行号高亮与差异切换。

## 服务和数据

仅处理本会话出现的项目文件与链接，宿主核对项目身份、目录、原文、扩展名和打开方式。网页与 Markdown 各自选择系统默认或指定应用。使用 React 元素渲染，不执行返回的 HTML 或脚本。

## 验收路径

从已核准的文件变更打开只读代码，查看行号后返回差异，搜索模型池并取消外观修改。聊天宽度和草稿保留。外部应用由用户点击触发，原始文件不被预览写入。Git 操作只在悬浮球和任务交付出现。

## 实现与验证

助手消息使用 react-markdown 与 remark-gfm 呈现表格、列表、强调、代码块和链接，跳过原始 HTML。远程图片以点击打开为准，不自动发送请求。代码预览复用已有语言映射、行号和高亮。默认调用 Windows 关联，Chrome 和 VS Code 从常规安装位置启动，缺少工具时提示核对设置。仅实际点击启动外部程序，自动流程没有操作用户的浏览器或 IDE。项目内临时源码的读取使用真实工作树验证。

本地验证通过前端主流程和契约回放、Go 主流程与 vet、冻结参考及 OpenSpec。Windows 构建与交互验收单独记录。便携包 SHA-256 为 47aaa79e033342b047eb72fadce8cb83c385e9dcf2521b28a7016bedfb3b64b8。

## Windows 交付

[构建 5419d9b](https://github.com/tppioneer/Argus/actions/runs/50837491203) · [安装包](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.53/Argus-Setup-Windows-x64.zip) · [SHA-256](https://github.com/tppioneer/Argus/raw/release-archive/releases/0.6.0.53/Argus-Setup-Windows-x64.zip.sha256)

Windows WebView2 实拍　[code](evidence/git-01/codex-code.png) · [focus-settings](evidence/git-01/codex-focus-settings.png)。模型响应由本地测试服务提供。
