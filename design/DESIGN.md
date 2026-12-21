# Argus Windows 设计规范 · V0.0.1

[按画面编号查找截图](SCREENS.md) · [交互与验收](INTERACTIONS.md) · [设计变量源文件](tokens.json) · [组件源码](../frontend/src/components/ui)

在 `frontend` 运行 `npm run dev`，打开本机开发地址下的 `/catalog.html`。可用键盘操作搜索、Agent 筛选、多选、撤销和确认对话框。切换深浅色后，进入「设计变量」查看浏览器实际计算的变量值。组件示例使用内存中的模拟数据，切换分类会重置演示。新增界面优先从组件库组合，已有画面以对应 Windows 截图和原型交互为验收依据。

## 按图还原

[设计索引](index.html) 收录 182 个界面状态。按编号打开原图和 `design/specs/<编号>.json`，例如 [07A 标注](specs/07A.json)。先核对 `route`、`action` 和 `expected`，再从 `source` 找到对应模块。以 `baseline` 和 `sha256` 确认使用同一版 PNG。

- 176 个常规状态使用 `computed-layout` 标注。`elements[].box` 按视口左上角记录 x、y、宽、高，单位为 CSS 像素。`elements[].style` 是 `styles` 的下标，可核对字体、间距和颜色。`scene` 指向该状态的操作脚本。
- S01–S05 和 P08 沿用 6 张静态图，标注方式为 `static-png`。位置来自原图，未采集运行时样式。标准版默认关闭安全护栏，这些编号只作设计参考。
- [客户区参考图清单](client/manifest.json) 另收录 10 张模拟画面，不计入上述 182 个状态。07A 与 30 各有 5 张，分别为 1000 × 600、1280 × 720、1340 × 836 的 100% 画面，以及 1340 × 836 的 125% 和 150% 画面。这组图从窗口内容左上角开始，按各自采样倍率换算。Windows 实机的系统字体、缩放与窗控表现仍需以实际环境为准。

## 窗口与布局

下表以 [07A 项目会话](screenshots/07A-project.png) 为例。单位均为 CSS 像素。主图集 PNG 按 2 倍采样，从图片量得的像素值除以 2 后即为视口坐标。标注已经换算好。还原客户区位置时再减去窗口偏移量（38，32）。桌面渐变和四周留白只用于模拟窗口外环境。

| 区域 | 参考值 | 设计变量或定位规则 |
| --- | --- | --- |
| 浏览器视口 | 1416 × 900 | 参考 PNG 为 2832 × 1800 |
| 还原状态窗口 | 1340 × 836 | 左 38，上 32，圆角 11，阴影 `window-shadow` |
| 标题栏 | 46 | `titlebar-height`，品牌图标 25，右侧窗控区域 142 |
| 项目栏 | 266 | `sidebar-width`，紧凑状态外壳 224，项目会话页 245 |
| 导航与会话条目 | 37 / 33 | `nav-height`、`session-height`，内容溢出时滚动 |
| 主内容区 | 弹性宽度 | 项目页左右留白 `history-gutter` 为 `clamp(22px, 3.17cqw, 52px)`，容器宽度不超过 1160 时改为 23 |
| 主按钮与输入框 | 37 / 36 | `button-height`、`field-height`，圆角 9，键盘焦点轮廓 2 |
| 图标 | 16 / 18 / 21 / 53 | 小控件 / 常规 / 项目列表 / 项目标题，常规图标线宽 1.8 |

- 复用 `frontend/src/components/shell/Windows.tsx` 中的 `WinBar`、`Projects`、`HistoryRow` 和 `Profile`。07A–07G 的标题栏与项目树保留在 `features/history`，以保留原图的布局差异。
- 字体随前端依赖打包。公共入口 `src/entries/common.ts` 载入 Inter 与 Noto Sans SC 可变字体。Windows 中文优先使用 Microsoft YaHei UI。代码和路径使用等宽字体。基础正文 14，行文本 13.5，辅助信息 12 到 13，页面标题 26。变量字体允许中间字重，避免把所有标题统一设成 700。
- 品牌图标读取 `src/assets/brand/Argus.svg`。通用图标来自 lucide-react，Agent 标识使用本地 SVG 包。仅为单色图标开启深色反相。项目图形保持独立，Agent 标识与项目颜色分别表达来源与归属。

### 项目会话与多 Agent

- **07A–07G**　[项目页](../frontend/src/features/history/history.css) 以 `.desk` 的内容区作为 `history-window` 尺寸容器，桌面留白不参与计算。搜索框宽度为 `clamp(130px, 16.908cqw, 265px)`，普通行高为 `clamp(71px, 10.174cqh, 90px)`，紧凑行高为 `clamp(68px, 8.4cqh, 82px)`。宽度不超过 1160 时收窄项目栏和筛选控件，高度不超过 815 时压缩标题留白、侧栏行距和底栏。07G 只展开侧栏的历史分组，主列表保持 07A 的项目范围。
- **09、09A**　项目名旁带下拉箭头。分支、下方的「本地环境」和「默认权限」为只读信息。三种工作模式共用任务输入框。未接入 Agent 时保留项目和任务草稿，在输入区提供「接入 Agent」入口并禁用发送。
- **30、30A、30B**　[团队页](../frontend/src/features/modes/team.css) 的对话与右侧文件差异各自滚动。主控输入区和右下提交按钮始终留在各自的滚动区域之外。对话区宽度不超过 550 时收起次要图标、缩小分工卡片，宽度不超过 440 时进一步压缩间距。关闭右栏后可从顶栏恢复。提交配置复用会话弹窗，发送结果追加到主控对话，保留用户草稿。
- **51A、53A、67A**　Bot 的项目问题放在对应任务行，排队任务单独标明等待原因。仅归档完成页显示已归档的会话数和保留工作区的结果，避免把保留的空间计入释放量。

## 设置中心

左下角 [SettingsGear](../frontend/src/components/shell/SettingsGear.tsx) 打开同一个 [设置对话框](../frontend/src/features/settings/center.tsx)。原工作台留在遮罩下，关闭后焦点回到触发控件。主导航不单列 Agent 管理或快捷键入口。

- 参考窗口中的对话框居中，最大 984 × 684，圆角 18。左栏宽 230，顶部放搜索框，下方是分类，个人资料固定在底部。右栏标题区高 82，底部操作区高 72，中间内容独立滚动。较小窗口按 [center.css](../frontend/src/features/settings/center.css) 收缩。
- 「Agent 与模型」内用三个页签切换「Agent 接入」「模型目录」「轮询池」。管理某个 Agent 时原位显示详情和返回箭头。勾选框表示模型是否可用，星标表示默认模型，文字标明默认 Agent。参照 04、05、12、13、18、P02。
- 「常规」用缩略图展示浅色、深色和跟随系统。默认打开方式仅保留两行，下拉框中的应用图标与回复中悬停提示的图标一致。不可用选项禁用并加文字说明。用 27 对照初始值，P04、P05 对照同一组指定应用的明暗外观。
- 提醒预览放在「通知与专注」中，示例注明出现时机。用 [P01–P08](SCREENS.md#m12) 核对提醒、项目偏好、本机显示名称和只读企业策略。

## 对话主窗口

[聊天窗口 C01–C20](SCREENS.md#m13) 与 20–28 共用会话布局。消息列和下方输入区最大宽度均为 838，居中对齐。用户消息靠右，Agent 署名和正文靠左。输入区随内容增高，阅读历史时可返回最新消息。

| 内容 | 视觉与操作 |
| --- | --- |
| 正文与执行记录 | 正文 15，行高 1.82，长文本可折行。标题、列表、引用、行内代码分层排版。完成后默认收起思考摘要与工具调用，以耗时和次数提示可展开内容 |
| 代码与图表 | 代码用等宽字体，保留缩进，横向滚动或手动切换自动换行。图表和数据表呈现同一组数值。用 C15、C16 核对深色下的图例、轴线与语法颜色 |
| 图片与流程图 | 同一条回复中的多种结果共用一块区域。图片按原比例缩放。放大后仍在原消息上下文中，关闭后返回原会话。流程图可切到 Mermaid 源码 |
| 文件与网址 | 行内显示类型图标和可读标签，外部打开用斜向箭头，仅可复制时用复制图标。悬停或聚焦可核对完整路径、网址与目标应用。网站卡片可显示缩略图、本机与局域网地址。服务停止或文件清理后用灰色和文字标明失效，保留复制操作 |

[会话快捷操作 H01–H02K](SCREENS.md#m14) 与普通审查会话共用同一个悬浮球。默认直径 40，侧栏打开或对话区变窄时缩至 38，移入输入框上方的状态行。扇形菜单直径 164–196，围绕球心展开。菜单不改变消息列与输入框的宽度。提示显示在圆盘左侧，空间不足时移到上方。

切换与提交复用同一规格的居中弹窗。顶部标识当前项目，底部固定操作区，中间内容可滚动。提交方式与目标分支放在一起，同步开关旁显示当前目标。仅显示工作区改动文件数，具体差异留在原有变更面板。未纳入的改动在回复内用次要文字说明。

H01G 的交接摘要分别展示已确认的业务规则、进度和待完成事项。H01H 在原会话右栏标明交接时的只读快照，保留文件切换，隐藏阅读进度、撤销和提交操作。H01I 与 H02K 分别给出深色交接与提交预览的弹窗基准，尤其注意选中态、辅助说明、提示词正文与主要按钮的对比度。

保留消息自身的预览和放大操作。网页和 Markdown 在外部应用中打开。会话中提供了内容的代码文件使用右侧只读标签。顶部显示文件名、路径和语言，行号随源码对齐，长行折行时保留一个行号。右侧面板同时只预览一个文件。详见 [回复组件与链接规则](../docs/CHAT.md)。

## 变量与主题

`design/tokens.json` 中的 `fixed` 为共享尺寸、间距、字体、圆角、阴影与品牌值。`light`、`dark` 必须拥有完全相同的键。每个键生成一个带 `--argus-` 前缀的 CSS 自定义属性，例如 `var(--argus-history-surface)`。同一颜色如果分别承担会话、外壳、编辑器语义，保留各自的键，避免改一处影响所有模块。

| 前缀或键 | 用途 |
| --- | --- |
| `chrome-*` | Windows 标题栏、导航、选中与悬停 |
| `history-*` | 项目页、表格、选区与标题 |
| `chat-*` | 对话区、输入区、气泡与代码周边 |
| `blue`、`success`、`warning`、`danger` | 信息、成功、待确认、错误，配合文本和图标 |
| `field-*`、`focus-ring` | 输入边框、焦点光晕与键盘焦点 |
| `menu-shadow`、`toast-shadow` | 浮层和可撤销提示 |

默认使用浅色。全页深色使用根节点 `data-theme="dark"`。局部示例使用 `data-argus-theme="light"` 或 `data-argus-theme="dark"`。原型中有独立截图的深色界面按对应截图核对。组件库补齐了其余状态的深色值，可用于预览。部分页面仍使用局部样式，尚未逐页验收深色模式。

修改变量时从项目根目录执行以下命令。生成器校验变量命名、跨主题键集合、固定值冲突和生成结果。生成的 CSS 应与 JSON 一起提交。

```powershell
cd frontend
npm run tokens
npm run tokens:check
npm run build
npm run test:ui
npm run visual
```

## React 组件

组件从 `src/components/ui/index.ts` 导出，局部样式以 `au-` 开头。通用组件保持受控，数据持久化、调用 Agent、发起 Git 操作和超时策略由调用方负责。完整组合示例在 [catalog/main.tsx](../frontend/src/catalog/main.tsx)。

| 组件 | 参数与行为 |
| --- | --- |
| `ProjectBadge` | `p` 使用样例项目序号 0 到 3，`hero` 切换大尺寸 |
| `AgentIcon` | `src`、`name`、可选 `size`，相邻已有名称时开启 `decorative`，黑色单色图用 `monochrome` |
| `Button` | 接受原生按钮属性与 ref。默认 `type="button"`。支持 primary、secondary、quiet、danger |
| `CheckMark` | `checked` 为布尔值或 `mixed`。渲染图形，由父按钮提供 `role="checkbox"`、`aria-checked` 和操作名称 |
| `SearchInput` | `label` 作为可访问名称和占位符，输入由 `value` 与 `onChange` 控制。Esc 清空并保留焦点 |
| `AgentFilter` | `items` 中首项为全部，按稳定 `id` 选择。方向键和 Home、End 导航，Enter 或空格确认，Esc 取消。空列表禁用 |
| `Toggle` | `label`、`checked`、`onChange`、`disabled`。原生按钮提供键盘操作，使用 switch 语义 |
| `ChoiceGroup` | `label` 为问题，`options` 包含 id、label 和可选 hint。原生单选组支持方向键，`onSelect` 只更新草稿 |
| `Dialog` | `open` 控制原生模态框。必传 title、confirmLabel、onConfirm、onCancel，支持 disabled 与 dangerous。关闭后焦点回到触发控件 |
| `StatusTag` | `tone` 取 info、success、warning、danger，子元素给出明确状态 |
| `Toast` | `onClose` 关闭，`onUndo` 可选。使用 status 语义，保持当前焦点 |

### 示例

在 `src/features/<模块>` 内可以这样组合受控组件。确认按钮只写入当前会话的已选答案，调用方负责验证请求仍然有效。

```tsx
import { useState } from 'react'
import { Button, ChoiceGroup } from '../../components/ui'

export function NextStep({ answer }: { answer: (id: string) => void }) {
  const [draft, select] = useState<string>()
  return (
    <>
      <ChoiceGroup
        label="如何继续？"
        value={draft}
        options={[
          { id: 'review', label: '仅补充分析' },
          { id: 'fix', label: '按方案修复' },
        ]}
        onSelect={select}
      />
      <Button disabled={!draft} onClick={() => draft && answer(draft)}>
        确认选择
      </Button>
    </>
  )
}
```

## 验收重点

1. 搜索、筛选和批量操作以可见结果为范围。组件库示例在改变条件时清空选择，并演示放回项目与撤销。页面级行为以对应的交互文档为准。
2. 后台进度在原位置更新。只有用户主动进入决策或执行危险操作时才打开模态框。等待中的子任务保留上下文，其他任务可继续执行。
3. 键盘焦点保持可见。状态同时使用图形与文本。系统减少动态效果时停用开关过渡。中文输入法组词时不响应搜索框的 Esc 清空操作。
4. 组件库的 [交互测试](../frontend/src/catalog/smoke.mjs) 覆盖关键词、键盘筛选、部分选中、撤销、对话框关闭和焦点返回、提醒开关与主题切换。按图核对时先比较视口、字体、缩放和数据状态，再检查布局和颜色。

## 可选的企业安全护栏

标准版默认隐藏护栏入口和判定标签。企业版的[静态参考图 S01–S05](SCREENS.md#m11) 在项目与分支旁标明模型范围，受限项保留名称、锁图标和原因。S03 展示会话规则，P08 展示组织管理的只读白名单。拦截提示放在输入框下方。批量任务仅在对应行展示等待或限制，主控汇总不抢占焦点。

## 确认操作和滚动条

- 输入框和待确认卡组成固定底区。卡片与输入框同宽，侧栏、变更面板和终端开关后仍在同一列。
- 立即执行的主操作用蓝底按钮，稍后、取消等次操作使用带轮廓的按钮，拒绝用浅红描边。悬停和键盘焦点均提供反馈。
- 滚动条共用透明轨道与圆角滑块。横向和纵向均留出 10 px 操作区，常态滑块 6 px，悬停和拖动加深。暗色主题使用亮滑块，系统强制配色时沿用原生控件。
