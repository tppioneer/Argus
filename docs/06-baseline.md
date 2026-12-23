# 设计冻结与产品开发

| 用途 | 固定位置 | 约定 |
| --- | --- | --- |
| Windows 设计 V0.0.1 | [design-v0.0.1](https://github.com/tppioneer/Argus/tree/design-v0.0.1) · [e0920684942f504e5e29bccc3cc4fdf3096c7335](https://github.com/tppioneer/Argus/commit/e0920684942f504e5e29bccc3cc4fdf3096c7335) | 带说明的 Git 标签，锁定 159 张原图、同编号 JSON、交互与 10 张客户区参考。固定提交用于旧版复核及未变更界面 |
| 设计演进 | [viewshot](https://github.com/tppioneer/Argus/tree/viewshot) | 保留设计工程。将来产生新版时建立新标签，旧标签不移动 |
| 产品开发 | [main](https://github.com/tppioneer/Argus/tree/main) | 从空树提交 `49813f1a38e4bc2819cfeae8fffb849ec635a15e` 独立延续。仅维护产品代码、工程文档与测试 |

标签是版本指针，未修改 GitHub 仓库保护规则。不要用分支名替代引用中的标签。若标签解析结果与上表不同，以固定提交复核，查明后再更新产品引用。

## 同时查看两个目录

在已有的产品仓库根目录执行以下 PowerShell 命令。仅当没有现成参考目录时才需要添加工作树。主目录继续开发，旁边的目录用于对照。

```powershell
git fetch origin tag design-v0.0.1
$expected = 'e0920684942f504e5e29bccc3cc4fdf3096c7335'
$actual = git rev-parse 'design-v0.0.1^{commit}'
if ($LASTEXITCODE -ne 0 -or $actual -ne $expected) { throw 'Design baseline mismatch' }
git worktree add --detach ../Argus-reference $expected
```

按[逐图映射](screen-map.md)选择编号，从参考目录的 `design/specs/<编号>.json` 定位 PNG、组件、样式、操作和预期结果。按 [04 前端设计](04-frontend.md)核对复用范围。仅需查看时可直接打开 [界面清单](https://github.com/tppioneer/Argus/blob/design-v0.0.1/design/SCREENS.md)。静态参考不依赖开发分支安装原型工程。

本地有标签时，在 `frontend` 下执行 `npm.cmd run reference:check`。脚本只读标签、编号清单和 39 份首版参考 JSON。常规 CI 在浅克隆中使用 `npm.cmd run verify`，无需额外拉取设计资源。

## 变更路径

1. 需求变更先更新需求号、验收用例和涉及的视图状态。首版裁剪后的新状态在前端设计中明确标识，不能声称已有整页截图。
2. 如确需变更视觉基准，在设计线上单独评审和记录。新版本采用新标签，产品通过显式提交更新映射。禁止将设计分支整体合入产品线。
3. 产品增量以 `main` 为基础，依次记录工单、源码、回归结果和待完成事项。一次只维护一个当前开发项。只引用必要设计数据，迁移图标、字体或第三方源码时同步许可。
4. 当前开发仅用标准环境。从首次启动起保持默认关闭设置，S01–S05、P08 仅作静态索引，不进行护栏运行或边界测试。

<a id="bot-v5-baseline"></a>
## 我的 Bot V5 专项优先级

「我的 Bot」的新开发以 [V5 01–25](117-bot-v5-review.md) 为准。业务和权限语义以[六条需求](01-requirements.md#bot-v5-requirements)及[OpenSpec](../openspec/changes/refactor-bot-conversations/proposal.md)为准。历史阶段条、批次代替对话、默认写入和主控直接执行均不沿用。未覆盖的共用交互仍按下方 viewshot-v2 和冻结的 design-v0.0.1。V5 仅是 Bot 设计增量，未修改任何分支基准或冻结标签。

<a id="interaction-v2"></a>
## 新版交互适用顺序

1. 当前产品的操作、状态、文案和流程冲突按 [viewshot-v2 · abe1d6d](https://github.com/tppioneer/Argus/tree/abe1d6dc958806c1889facd8651ba93fe02df9d7) 对照。先核对[交互](https://github.com/tppioneer/Argus/blob/abe1d6dc958806c1889facd8651ba93fe02df9d7/design/INTERACTIONS.md)与该提交的可操作演练，再查[画面编号](https://github.com/tppioneer/Argus/blob/abe1d6dc958806c1889facd8651ba93fe02df9d7/design/SCREENS.md)。演练数据和模拟动作不作为真实能力。
2. [冲突表](63-my-bot-architecture.md)与[前端状态](04-frontend.md#bot-ui)说明对应版本。未变化的 Windows 视觉和 31 项历史 Mock 验收继续按 design-v0.0.1。编号相同也要区分提交，不能用旧 JSON 覆盖新版交互。
3. 只引用原型，不合并分支、不复制其源码或工程到产品。每个模块开工前和交付前核对最新分支与已记录提交的差异，更新[逐项对照表](64-viewshot-v2-review.md)。同编号、同图、同 version 均不能替代操作与预期的核对。存在新决定时，先记录变更和验收再开发。冻结标签及两条设计分支保持不动。
