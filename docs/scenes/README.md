# 制作 Argus 会话装扮

在 **设置 → 常规 → 外观 → 主题装扮** 选择「圣诞雪景」。在预览区拨动一侧的树、扫过下沿，再点「完成」。选择「关闭」可停用，取消设置会放弃本次修改。「减少动态效果」和系统减少动画任一生效时只显示静态布景。装扮默认关闭，与明暗配色独立。

## 五分钟做一个自己的包

1. 下载 [最小示例（v1 兼容）](../../frontend/public/scenes/minimal.zip) 或 [完整圣诞雪景（v2）](../../frontend/public/scenes/christmas.zip)，展开到一个空目录。GitHub 文件页可点 Download raw file。
2. 在 UTF-8 编码的 `manifest.json` 中，把 `id` 改为 `winter-lab`，写入自己的名称和作者。内置的 `christmas` 不能覆盖。编辑器可关联 [v2 JSON Schema](manifest.v2.schema.json) 或 [v1 JSON Schema](manifest.schema.json)，不要往清单中插入额外字段。
3. 用透明底静态 PNG 替换 `assets/` 中的素材和预览封面 `preview.png`。深色版可单独提供。在 `v2` 中，可用 `anchor: "top-right"` + `flipX: true` 复用顶部挂件，也可用 `effects` 组合飘雪（`snow`）、自定义贴图粒子（`particles`）、地面互动（`ground`）、氛围渐变（`ambient`）或低频天际划过彩蛋（`flyby`）。
4. 在包含清单的目录打开 PowerShell，执行下面的命令。不要把外层文件夹一起压进去。
5. 点击「导入 ZIP」，在实际配色下检查预览，点「完成」。修改同一 ID 的包时先移除旧包，再导入新版。更改不满意可点「取消」。如果只想暂停，选「关闭」即可保留已导入包。

```powershell
Compress-Archive -Path manifest.json, preview.png, assets -DestinationPath ..\winter-lab.zip
```

## 安全限制（v1 与 v2 共用）

ZIP 采用 Store 或 Deflate。根目录必须有清单及封面，可附最多 10 张素材（包内合计 ≤ 12 个文件）。包 ≤ 1 MiB，解压合计 ≤ 3 MiB，清单 ≤ 16 KiB，单图 ≤ 1 MiB 且宽高各不超过 1536 像素，所有图片合计 ≤ 400 万像素。仅支持静态 PNG（拒绝 APNG）。文件名区分大小写。只使用包内声明的参数与图像，不执行脚本、读取工作区或请求远程素材。已导入包与启用状态保存在当前 WebView 配置中，导入列表编码后最多 250 万字符，清除该配置会移除本地副本，请保留 ZIP。

## 规范 v2（推荐）

客户端同时兼容 `schemaVersion: 1` 与 `schemaVersion: 2`。`v2` 将图层与特效纳入同一套 `z`（`0–20`）排序，实现远景粒子、前景装饰、积雪与前景晶花的自然景深穿插。

| 顶层字段 | 约束 |
|---|---|
| schemaVersion | 必填，整数 `2` |
| id | 1–32 个字符，小写英文字母开头，可含数字和短横线，不能与已有 ID 冲突 |
| name / author | 分别为 1–24、1–40 个字符，不含控制符 |
| version | 主题版本，三段数字，每段 1–3 位 |
| minClient / maxClient | 客户端四段版本，每段 1–3 位，兼容区间包含两端 |
| backdrop | 可选，`light` / `dark` 边缘柔和色雾（`edgeTint` + 受限 `opacity`）与夜间 `glow` |
| layers | 0–8 个图层，按 `z` 与特效统一排序 |
| effects | 可选，0–5 个类型化特效数组 |

| 图层字段（v2） | 说明 | 默认值 |
|---|---|---|
| anchor | `top-left` / `top-right` / `bottom-left` / `bottom-right` / `top` / `bottom` / `background` | 必填 |
| light / dark | `assets/` 下的 PNG，`dark` 省略时回退到 `light` | `light` 必填 |
| scale / offsetX / offsetY | 缩放 `0.2–2`，偏移 `−120` 至 `120` 逻辑像素 | `1` / `0` / `0` |
| minWidth | 会话区最小宽度 `0–3000`，设置预览忽略该限制 | `0` |
| z | `0–20`，与 `effects[]` 统一排序 | `6` |
| flipX / opacity / blendMode | 水平镜像、透明度 `0–1`、混合模式 `source-over` / `screen` / `lighter` | `false` / `1` / `source-over` |
| pivot | 旋转支点 `bottom` / `top` / `center` | 按锚点自动推导 |
| interaction / swingLimit / returnMs | `none` 或 `swing`（命中非透明像素并按指针速度调制摆幅） | `none` / `7.5` / `1300` |
| motion | 声明式常驻微动效：`none` / `sway` / `pulse` / `float`（减少动画时静止） | `none` |

| 特效类型（`effects[].type`） | 说明 |
|---|---|
| `snow` | 多景深飘雪：支持 `flakeStyle`（`crystalline` / `soft` / `mixed`）、`layer`（`all` / `far` / `near`）、`density`、`speed`、`wind` |
| `particles` | 通用自定义 PNG 粒子（`sprites` 1–4 张）：支持正负 `gravity`（下落或上升）、`wind`、`spin`、`minRadius` / `maxRadius`、`opacity`，适合花瓣、落叶、微光等非雪景主题 |
| `ground` | 可交互地面沉积层（`kind: "snow"`）：柔和羽化积雪、指针推积回落与扬雪 |
| `ambient` | 两侧边缘氛围光晕渐变（受限透明度，不影响正文对比度） |
| `flyby` | 低频天际划过彩蛋：支持内置 `preset: "santa-sleigh"` 或自定义 `sprite` / `darkSprite`、`minIntervalSec` / `maxIntervalSec`、`durationMs`、`trail`（`sparkle` / `none`）；整张画布处于 `z-index: -1`，始终位于用户气泡与 Agent 正文之下 |

## 规范 v1（向后兼容）

已有 `schemaVersion: 1` 包（见 [v1 Schema](manifest.schema.json) 与 [minimal.zip](../../frontend/public/scenes/minimal.zip)）无需修改即可继续导入，加载器会自动映射为统一运行时模型（`left`/`right` 映射为底角，旧雪景参数映射为前后分层雪晶与柔和积雪）。

画布固定在主会话且位于独立层叠上下文的底层（`z-index: -1`），不会遮挡用户气泡、Agent 回复文字框、输入框与浮层操作。侧饰与雪景柔和羽化于两侧留白，窄窗口自动缩小或隐藏，悬停只读取坐标，文字选择、链接、输入与滚动仍归原控件处理。
