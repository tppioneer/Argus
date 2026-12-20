# 按原型编号还原 Windows 界面

[图集](../index.html) 和 [界面清单](../SCREENS.md) 的 159 个编号各有一张原图和一份同编号 JSON。图集中点击「查看标注」，选择一个区域即可查看矩形。下拉框展示最多 28 个不同名称，下载的文件保留更多条目，包括重复的会话行。标注是关键组件的测量记录，完整结构和交互以相应 TSX、CSS 及[交互说明](../INTERACTIONS.md)为准。

## 先看一个例子

打开 [30A](../index.html#30A) 和 [30A.json](30A.json)。`route` 给出演练起点，按 `action` 操作，对照 `expected`。第一条标注是团队主控的「提交代码」弹窗。它距整张画面的左、上边缘分别为 445、170.81，宽 526、高 558.38，单位为 CSS px。桌面客户区原点为 (38, 32)，换到窗口内部即 (407, 138.81)。仅在最后栅格化时取整。阅读 `styles[0]` 获取样式，提交后对照 [30B](30B.json)。

## 字段与单位

| 字段 | 读取方式 |
| --- | --- |
| `version`、`id`、`section`、`title` | 版本、编号与图集目录，编号始终是字符串 |
| `baseline`、`sha256` | 相对于本 JSON 的 PNG 路径和文件哈希。与 [哈希清单](../screenshots.sha256) 对应 |
| `viewport` | 浏览器视口 1416 × 900，DPR 2，原图 2832 × 1800。窗口 `client` 用 [左，上，宽，高] 表示。浏览器桌面留白不进 Windows 客户区 |
| `route`、`action`、`expected` | 入口、到达此状态的操作及画面应表达的结果。相邻状态可能共用 URL |
| `source`、`related`、`scene`、`tokens` | 相对路径，分别指向所属模块入口、关联组件与样式、场景脚本和设计变量。具体组件见[模块交接表](../../docs/HANDOFF.md) |
| `method`、`theme` | 标注来源及主题。企业存档无运行脚本，`scene` 为 null |
| `elements[].label`、`selector`、`box` | 可读名称、定位线索和矩形 [x, y, w, h]。通用 CSS 选择器可能匹配多项，结合名称、顺序和坐标判断。iframe 偏移已计入 |
| `elements[].role`、`state` | 适用时记录焦点、只读、禁用、选中、展开和按下等状态。没有列出的状态请看组件实现 |
| `elements[].style`、`styles` | 样式表的零基索引与去重后的样式。包含字体族、字号、字重、行高、颜色、背景、圆角、内边距和间距，按需附顶边框、渐变和阴影 |

153 个常规状态使用 `computed-layout`，在字体就绪并完成截图后记录可见区域，每个画面最多 110 项。颜色和几何值只对应当前主题和视口。响应式布局参照[设计规范](../DESIGN.md)和[模拟客户区](../client/README.md)，不要把坐标硬编码进业务组件。

S01–S05 和 P08 使用 `static-png`，根据既有 PNG 和样式静态整理，每张标出 16 个区域，见[归档来源](../reference-archive.json)。坐标是估算值，无运行时样式表，不能作为护栏行为验证记录。

## 维护

在 `frontend` 目录执行。检验当前提交无需重录任何原图。

```powershell
npm.cmd run build
npm.cmd run gallery:check
npm.cmd run visual -- --id 30A,30B --save
npm.cmd run client:check
```

仅在设计变动已获确认时才更新基准。运行 `npm.cmd run measure` 生成 153 对候选文件到 `test-results/candidates`。传入脚本名前两位可限定测量范围，例如 `npm.cmd run measure -- 21` 只测团队提交场景。测量不会写入设计目录。

按 `screens.json` 的 `file` 字段人工核对并采纳变更的 PNG。全量候选齐备且逐张匹配后，执行 `node scripts/gallery.mjs --record-specs --record-baseline` 重新生成 JSON、索引和哈希。再用 `npm.cmd run verify` 验证。未变更的静态归档始终从现有文件读取，常规版不可进入企业场景。
