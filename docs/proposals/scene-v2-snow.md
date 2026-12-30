# Argus 改进提案 · 主题装扮规范 v2 与圣诞雪景视觉重做

本提案已于 PR #100 确认并在分支 `feat/scene-v2-snow` 完成实施（交付版本 `SCENE-03 · Windows 0.6.0.215`），实施中同步落地了“圣诞老人与整张装扮画布位于用户与 Agent 正文框之下（`isolation: isolate` + `z-index: -1`）”的层叠约束。沿用 [SCENE-01 / SCENE-02](../scenes/README.md) 的“零脚本声明式沙箱、默认关闭、与明暗配色独立、不拦截会话交互”原则，不修改审批、权限与主会话正文布局。配套 OpenSpec 记录见 [proposal.md](../../openspec/changes/scene-v2-and-snow/proposal.md)、[design.md](../../openspec/changes/scene-v2-and-snow/design.md) 与 [verification.md](../../openspec/changes/scene-v2-and-snow/verification.md)。

## 1　现状诊断（基于代码与实机截图）

### 1.1 圣诞雪景的 5 项视觉与动效短板

结合 [snow.ts](../../frontend/src/ui/snow.ts)、[snowfall.ts](../../frontend/src/ui/snowfall.ts)、内置资源包 [christmas.zip](../../frontend/public/scenes/christmas.zip) 及 [SCENE-02 实机记录](../evidence/scene-02/dark.png)（[浅色](../evidence/scene-02/light.png) · [扫雪演示](../evidence/scene-02/snow.webp)），当前效果不理想的主要原因如下：

| 维度 | 当前实现 | 导致的观感问题 |
|---|---|---|
| 雪花形态与浅色配色 | `snowfall.ts` 的 `sprite()` 仅预渲染 3 个纯径向渐变圆点；浅色模式使用灰蓝 `rgb(107,151,193)` 且中景透明度达 `0.57–0.98` | 深色模式像模糊白圆斑；浅色模式白底配蓝灰点，观感接近“污渍/噪点”而非白雪 |
| 动画帧率 | `snow.ts` 以 `if (now - last >= 32)` 人为节流至约 30fps | 在 60Hz/120Hz 屏幕上飘雪、扫雪、树枝回弹发涩 |
| 底部积雪与层级穿帮 | `snowfall.ts` 为雪堆绘制 2px 硬亮描边（深色 `#e1effffa`）与 `fillRect` 像素小横条；`snow.ts` 先画树后画雪堆（`height = 40`） | 雪堆呈硬边矢量贴纸感；`assets/tree.png` 底部树干与三个礼物盒几乎被埋死，且树底偶露 1–2px 红盒穿帮边线 |
| 左右硬裁剪通道 | `snow.ts` 将画布硬裁剪为左右两条窄矩形 `rect(0, top, edge, ...)`，雪花内侧仅 12px 淡出 | 左右两侧像挂了两条竖直“雪帘”，中间完全真空，底部雪堆被切成两坨孤岛 |
| 圣诞树素材与交互 | `christmas.zip` 左右图层完全复用同一张 `tree.png`/`night.png` 与相同缩放；扁平矢量树冠左侧存在半颗截断彩球；鼠标碰树做整棵刚体旋转 | 复制粘贴感强，与 Argus 极简现代工作台气质冲突；夜间版缺少柔和暖光氛围；刚体晃动像纸板立牌 |

### 1.2 插件规范 v1 的 6 项扩展性瓶颈

核对 [manifest.schema.json](../scenes/manifest.schema.json)、[scenes.ts](../../frontend/src/ui/scenes.ts) 与 [ScenePicker.tsx](../../frontend/src/ui/ScenePicker.tsx)，当前 v1 的安全壳子设计扎实（静态 PNG 校验、像素总量上限、无脚本执行），但业务抽象与“圣诞雪景”强耦合，难以扩展至其他主题：

1. **特效写死为下雪与扫雪**：`effects` 没有 `type` 抽象，直接平铺 `density / speed / height / radius / swing / returnMs`，[snow.ts](../../frontend/src/ui/snow.ts) 无条件创建 `snowfall()`，无法表达花瓣、落叶、雨丝、萤火虫、春节灯火或极光氛围。
2. **锚点锁死底角且缺少基础图层属性**：`anchor` 仅有 `left | right | background | bottom`，`left`/`right` 固定贴底且 `offsetY` 受限于 `[-120, 120]`，无法挂设顶部松枝、灯笼或垂花；缺少 `flipX`、`opacity`、`blendMode`，且所有图层强制压在特效后方，无法实现前后景穿插。
3. **交互与常驻微动效单一**：交互仅支持绕底边中心旋转的 `swing`，无法支持顶部悬挂物摆动；禁止 APNG 的前提下又缺少声明式微动效（如灯光呼吸 `pulse`、微风轻摆 `sway`），静态贴图缺乏生命力。
4. **内置装扮硬编码**：[ScenePicker.tsx](../../frontend/src/ui/ScenePicker.tsx) 在加载、列表渲染、禁删逻辑中多处写死 `'christmas'`，无法通过配置清单扩展更多官方装扮。
5. **缺少向前演进缓冲**：`scenes.ts` 对每层对象调用精确键白名单 `exact()`，且 `schemaVersion === 1` 强相等，新增任何可选属性都会触发旧校验失败。
6. **存储受限于 `localStorage` Base64**：导入 ZIP 以 Base64 编码整体塞进单个 `localStorage` key，上限截断在 `2,500,000` 字符（约 1.8 MiB 原始包），导入 2–3 个较精致的主题包即触发空间不足。

---

## 2　演进目标与安全边界

- **保留零脚本沙箱**：继续仅接受 ZIP + `manifest.json` + 静态 PNG（拒绝 APNG、脚本、外链及任意目录穿越），沿用单包 ≤ 1 MiB、解压 ≤ 3 MiB、单图 ≤ 1536px、总像素 ≤ 400 万约束。
- **100% 向后兼容 v1**：客户端同时支持解析 `schemaVersion: 1` 与 `schemaVersion: 2`。既有 [minimal.zip](../../frontend/public/scenes/minimal.zip) 和用户自制 v1 包无需修改即可正常加载，并自动规范化为统一运行时场景模型，同步享受 60fps 与新版渲染质量。
- **不侵入正文与交互**：保持默认关闭、明暗配色独立、`pointer-events: none` 不抢占文本选择/滚动/输入，继续遵守「减少动态效果」、系统 `prefers-reduced-motion` 及窗口隐藏/最小化自动暂停。
- **控制单 PR 风险**：本次 PR 聚焦 **规范 v2 + 渲染引擎升级 + 圣诞雪景重做 + 内置装扮注册表化**；将用户导入包持久化从 `localStorage` 迁移至 Go 本地应用数据目录与 SQLite 索引的改造建议拆为二期独立工单（见第 6 节待确认项）。

---

## 3　主题装扮规范 v2 草案

### 3.1 统一运行时模型与兼容映射

`scenes.ts` 在解码后将 `v1` 与 `v2` 统一转为内部 `NormalizedScene`：

- `v1` 的 `anchor: "left" | "right"` 自动映射为 `bottom-left | bottom-right`，`pivot: "bottom"`。
- `v1` 的 `effects` 对象自动拆分为标准特效组合：`snow`（带原 `density / speed`）+ `ground`（当 `height > 0` 时启用，带原 `height / radius`）。
- `v2` 的 `z` 取值扩展至 `0..20`（小数或整数排序），**图层与特效共享同一套 `z` 轴排序**，天然支持“氛围底衬 → 远景雪 → 装饰图层 → 呼吸暖光图层 → 前景雪与积雪”的层次穿插。

### 3.2 新增与扩展字段一览

#### 顶层字段（`schemaVersion: 2`）

| 字段 | 说明 | 约束 |
|---|---|---|
| `schemaVersion` | 规范版本 | 必填，整数 `2` |
| `id / name / author / version / minClient / maxClient` | 元信息与客户端兼容区间 | 沿用 v1 规则 |
| `backdrop` | 可选，明暗双模式的极淡氛围底衬（线性或角落径向微雾） | 仅允许预设结构与安全颜色；透明度上限强制限制（浅色 `≤ 0.16`、深色 `≤ 0.22`），确保阅读区对比度不受影响 |
| `layers` | 0–8 个静态 PNG 图层 | 扩展见下表 |
| `effects` | 0–5 个类型化特效数组 | 扩展见下表 |

#### `layers[]` 扩展字段

| 字段 | 类型 / 枚举 | 默认值 | 用途 |
|---|---|---|---|
| `anchor` | `top-left \| top-right \| bottom-left \| bottom-right \| top \| bottom \| background` | 必填 | 支持顶部挂件、四角布置与底边布景 |
| `z` | `0..20` | `5` | 与 `effects[]` 统一排序 |
| `flipX` | `boolean` | `false` | 水平镜像复用同一张 PNG，避免左右机械雷同或重复存图 |
| `opacity` | `0..1` | `1` | 图层透明度，适合氛围微光或远景树影 |
| `blendMode` | `source-over \| screen \| lighter` | `source-over` | 夜间暖光灯串/星芒叠层 |
| `pivot` | `bottom \| top \| center` | 按锚点自动推导（顶部锚点默认 `top`，底部默认 `bottom`） | 解决顶部挂饰与底部立饰旋转支点问题 |
| `interaction` | `none \| swing` | `none` | 沿用非透明像素命中，改为按指针切入速度调制摆幅 |
| `motion` | `{ type: "none" \| "sway" \| "pulse" \| "float", amplitude?, periodMs? }` | `none` | 声明式常驻微动效（减少动态效果开启时自动静止） |

#### `effects[]` 可组合特效类型

| `type` | 能力说明 | 适用场景示例 |
|---|---|---|
| `snow` | 多景深飘雪：支持 `flakeStyle`（`crystalline \| soft \| mixed`）、`density`、`speed`、`wind`、`lightColor / darkColor`、`depthRange`、`z` | 圣诞雪景、初雪、暴雪 |
| `particles` | 通用自定义粒子：可引用包内 `assets/*.png`（1–4 张贴图）或内置形（花瓣/星尘/微光），支持正负重力（下落或上升）、自转、缩放区间、明暗色与透明度、指针扰动 | 樱花飘落、秋枫、萤火虫、春节灯火星火、细雨 |
| `ground` | 可交互地面沉积层：支持 `kind: "snow"`、`height`、`radius`、柔和渐变配色、推积/滑落与回积速度 | 冬季积雪互动 |
| `ambient` | 边缘/角落柔和氛围光晕：受限透明度上限的冷暖渐变，支持柔和呼吸 | 浅色模式冷雾托白雪、深色模式冬夜微光或极光 |
| `flyby` | 低频天际划过彩蛋：沿顶栏下方柔和弧线掠过，支持自定义 PNG 贴图或内置圣诞雪橇预设、随机低频间隔（默认 `45–75s`）、过中区自动降低不透明度避免遮挡阅读，以及可选星尘尾迹（`trail: "sparkle" \| "none"`） | 圣诞老人驯鹿雪橇、流星、孔明灯、候鸟掠过 |

### 3.3 `v2` 清单示例

#### 示例 A：新版圣诞雪景（非对称构图 + 灯光呼吸 + 层次穿插）

```json
{
  "schemaVersion": 2,
  "id": "christmas",
  "name": "圣诞雪景",
  "author": "Argus",
  "version": "2.0.0",
  "minClient": "0.6.0.206",
  "maxClient": "0.6.0.999",
  "backdrop": {
    "light": { "edgeTint": "#dcebf8", "opacity": 0.14 },
    "dark": { "edgeTint": "#18283e", "opacity": 0.2 }
  },
  "layers": [
    {
      "anchor": "bottom-left",
      "light": "assets/pine-main-light.png",
      "dark": "assets/pine-main-dark.png",
      "scale": 1.0,
      "z": 6,
      "minWidth": 930,
      "interaction": "swing",
      "pivot": "bottom"
    },
    {
      "anchor": "bottom-left",
      "light": "assets/pine-glow.png",
      "dark": "assets/pine-glow.png",
      "scale": 1.0,
      "z": 7,
      "minWidth": 930,
      "opacity": 0.72,
      "blendMode": "screen",
      "motion": { "type": "pulse", "amplitude": 0.28, "periodMs": 3600 }
    },
    {
      "anchor": "bottom-right",
      "light": "assets/pine-side-light.png",
      "dark": "assets/pine-side-dark.png",
      "scale": 0.82,
      "flipX": true,
      "z": 6,
      "minWidth": 930,
      "interaction": "swing",
      "pivot": "bottom"
    },
    {
      "anchor": "top-right",
      "light": "assets/garland-light.png",
      "dark": "assets/garland-dark.png",
      "scale": 0.9,
      "z": 8,
      "minWidth": 1020,
      "pivot": "top",
      "motion": { "type": "sway", "amplitude": 1.8, "periodMs": 5200 }
    }
  ],
  "effects": [
    { "type": "snow", "z": 3, "density": 55, "speed": 22, "flakeStyle": "soft", "layer": "far" },
    {
      "type": "flyby",
      "z": 4,
      "preset": "santa-sleigh",
      "minIntervalSec": 45,
      "maxIntervalSec": 75,
      "durationMs": 4200,
      "trail": "sparkle"
    },
    { "type": "ground", "z": 9, "kind": "snow", "height": 28, "radius": 34 },
    { "type": "snow", "z": 11, "density": 48, "speed": 36, "flakeStyle": "crystalline", "layer": "near" }
  ]
}
```

#### 示例 B：非雪景扩展验证（春日樱花，纯声明式复用同一引擎）

```json
{
  "schemaVersion": 2,
  "id": "sakura-breeze",
  "name": "春樱微风",
  "author": "Community",
  "version": "1.0.0",
  "minClient": "0.6.0.206",
  "maxClient": "0.6.0.999",
  "layers": [
    {
      "anchor": "top-left",
      "light": "assets/branch.png",
      "pivot": "top",
      "z": 6,
      "motion": { "type": "sway", "amplitude": 2.2, "periodMs": 4800 }
    }
  ],
  "effects": [
    {
      "type": "particles",
      "z": 8,
      "sprites": ["assets/petal-1.png", "assets/petal-2.png"],
      "density": 42,
      "speed": 28,
      "gravity": 1,
      "wind": 14,
      "spin": 1.4
    }
  ]
}
```

---

## 4　圣诞雪景视觉与渲染重做方案

### 4.1 渲染引擎升级（同时惠及 v1 与 v2 包）

1. **解锁流畅帧率**：取消 `snow.ts` 中的 `now - last >= 32` 节流，改为按帧 `dt`（上限 `0.05s` 防切屏跳变）驱动，在 60Hz+ 屏幕上呈现丝滑飘雪与回弹；保持 `document.hidden`、`IntersectionObserver`、`argus:minimised` 与减少动态效果自动停帧。
2. **多形态雪花贴图集**：预渲染 3 类离屏 Sprite——细腻六角结晶（中景主导，带缓慢自转）、柔和散景微光（近景少量，降低不透明度避免糊斑）、细碎冰晶微粒（远景），不再全是单调圆形光斑。
3. **彻底改善浅色模式**：通过 `backdrop` 在两侧留白区域渲染极淡的冷雾渐变（边缘低透明、向阅读栏自然归零），让雪花在浅色模式下也使用**通透纯白 + 极淡冷灰描影**，彻底替换当前的 `#6B97C1` 蓝灰噪点。
4. **消除竖直硬切边**：将雪花与背景氛围的内侧过渡宽度从 `12px` 放宽至 `48–64px`，并改用柔和线性/平滑羽化，消除“两条竖直雪帘”割裂感。
5. **重做积雪质感与防穿帮**：
   - 移除 2px 硬亮白描边和 `fillRect` 横条噪点，改用双层柔和渐变 + 顶沿极淡羽化高光，营造松软积雪体感。
   - 降低默认雪堆高度（约 `26–30px`）并让前景雪堆位于树底前缘但自然承托树干/底座，彻底消除“礼物盒露出 2px 红线”的穿帮。
6. **更自然的摇摆物理**：树枝命中后的摆幅按指针切入速度连续缩放，并加入微弱二次谐波衰减，告别“一碰就满幅硬掰”。
7. **低频天际划过彩蛋（`flyby`）**：圣诞老人与奔跃驯鹿雪橇沿顶栏下方留白弧线低频掠过（默认每 45–75 秒随机触发一次，过中央阅读区自动调柔透明度并拖出缓慢消散的暖金星尘尾迹；减少动态效果或窗口隐藏时停用）。
8. **内置装扮注册表化**：将 [ScenePicker.tsx](../../frontend/src/ui/ScenePicker.tsx) 中的内置包清单抽离为数据数组，解耦 `'christmas'` 硬编码，为后续扩展多个内置主题铺路。

### 4.2 圣诞雪景美术方向（待评审二选一）

- **方向 A（推荐）：克制高级的冬日极简风**
  - 低饱和松林绿 + 柔白积雪 + 暖金微光星点，线条与光影质感对齐 Argus 现代深浅工作台；
  - 左右非对称构图（左下主树略高 + 暖光呼吸叠加层，右下较矮副松或水平镜像错落，可选右上极轻巧松枝挂饰），不抢对话阅读注意力。
- **方向 B：丰富温馨的节日插画风**
  - 保留彩球、礼盒与浓郁圣诞色彩，重绘精细度更高、无裁切瑕疵的插画素材，调整雪堆高度完整露出礼物盒与树底阴影。

---

## 5　分阶段实施与验收计划

### 阶段 1 · 本次 PR 草案评审（当前状态）
- 确认第 6 节的 3 项设计决策。
- 对齐 `docs/scenes/manifest.v2.schema.json` 字段边界与安全上限。

### 阶段 2 · 同分支（`feat/scene-v2-snow`）实现与验证
1. 升级 [scenes.ts](../../frontend/src/ui/scenes.ts) 支持 `v1` + `v2` 双版本解码与归一化，并新增 `docs/scenes/manifest.v2.schema.json`、更新 [docs/scenes/README.md](../scenes/README.md)。
2. 拆分并升级渲染引擎（场景编排、雪花/通用粒子、柔和积雪、氛围底衬与声明式微动效），重构 [ScenePicker.tsx](../../frontend/src/ui/ScenePicker.tsx) 内置装扮注册表。
3. 重绘并打包新版 [christmas.zip](../../frontend/public/scenes/christmas.zip)（含预览图与明暗素材），保留 [minimal.zip](../../frontend/public/scenes/minimal.zip) 验证 `v1` 零改动向后兼容。
4. 仅针对主流程执行自动化与实机核验（不编写边界单测）：
   - `frontend`: `npm ci` → `npm run verify`
   - 根目录：`go test -mod=readonly -count=1 ./...`
   - 实机核验：深色/浅色会话静态与动效录屏、扫雪与摇树手感、减少动态效果、v1 旧包（`minimal.zip`）导入兼容性、1000×600 紧凑窗口设置页布局。
5. 合并前按 [104-github-releases.md](../104-github-releases.md) rebase 最新 `main`，递增四段版本号并补齐对应版本说明后 Squash 合入。

### 阶段 3 · 后续独立工单（建议拆出）
- 将用户导入的主题装扮 ZIP 存储从 `localStorage` Base64 迁移至 Go 本地应用数据目录（文件系统 + SQLite 索引），突破 2.5M 字符容量限制并消除每次启动的全量 Base64 反序列化。

---

## 6　PR 评审待确认问题

请在 PR 评论中确认以下 3 项，确认后立即在当前分支进入编码实现：

1. **视觉风格定位**：采用 **方向 A（克制高级冬日极简风，推荐）** 还是 **方向 B（温馨节日插画风）**？
2. **素材重绘范围**：本 PR 是否同步重绘内置 [christmas.zip](../../frontend/public/scenes/christmas.zip) 的圣诞树/挂饰 PNG 素材，还是先只重构渲染引擎与 `v2` 规范？
3. **存储迁移排期**：是否同意将 `localStorage` → Go 本地目录存储拆到后续独立 PR（推荐，保持本次 PR 聚焦前端引擎与规范），还是希望一并纳入本次 PR？
