# Argus Windows 设计规范 · V0.0

[按画面编号查找截图](SCREENS.md) · [交互与验收](INTERACTIONS.md) · [设计变量源文件](tokens.json) · [组件源码](../frontend/src/components/ui)

在 `frontend` 运行 `npm run dev`，打开本机开发地址下的 `/catalog.html`。可用键盘操作搜索、Agent 筛选、多选、撤销和确认对话框。切换深浅色后，进入「设计变量」查看浏览器实际计算的变量值。组件示例使用内存中的模拟数据，切换分类会重置演示。新增界面优先从组件库组合，已有画面以对应 Windows 截图和原型交互为验收依据。

## 窗口与布局

下表以 [07A 项目会话](screenshots/07A-project.png) 为例。单位均为 CSS 像素。截图按 2 倍采样，换算坐标时需要除以 2。桌面渐变和四周留白用于模拟窗口外环境，原生窗口内容从标题栏开始。

| 区域 | 参考值 | 设计变量或定位规则 |
| --- | --- | --- |
| 浏览器视口 | 1416 × 900 | 参考 PNG 为 2832 × 1800 |
| 还原状态窗口 | 1340 × 836 | 左 38，上 32，圆角 11，阴影 `window-shadow` |
| 标题栏 | 46 | `titlebar-height`，品牌图标 25，右侧窗控区域 142 |
| 项目栏 | 266 | `sidebar-width`，紧凑状态外壳 224，项目会话页 245 |
| 导航与会话条目 | 37 / 33 | `nav-height`、`session-height`，内容溢出时滚动 |
| 主内容区 | 弹性宽度 | 项目页左右留白 `history-gutter`，取 3vw 并限制在 22 到 52 之间 |
| 主按钮与输入框 | 37 / 36 | `button-height`、`field-height`，圆角 9，键盘焦点轮廓 2 |
| 图标 | 16 / 18 / 21 / 53 | 小控件 / 常规 / 项目列表 / 项目标题，常规图标线宽 1.8 |

- 复用 `frontend/src/components/shell/Windows.tsx` 中的 `WinBar`、`Projects`、`HistoryRow` 和 `Profile`。07A–07F 的标题栏与项目树保留在 `features/history`，以保留原图的布局差异。
- 字体随前端依赖打包。公共入口 `src/entries/common.ts` 载入 Inter 与 Noto Sans SC 可变字体。Windows 中文优先使用 Microsoft YaHei UI。代码和路径使用等宽字体。基础正文 14，行文本 13.5，辅助信息 12 到 13，页面标题 26。变量字体允许中间字重，避免把所有标题统一设成 700。
- 品牌图标读取 `src/assets/brand/Argus.svg`。通用图标来自 lucide-react，Agent 标识使用本地 SVG 包。仅为单色图标开启深色反相。项目图形保持独立，Agent 标识与项目颜色分别表达来源与归属。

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

标准版默认隐藏护栏入口和判定标签。开启时，在新建会话的项目与分支旁显示模型范围，模型项用文字标注内部或外部。受限项保留名称，显示锁与原因，不能依赖颜色传递限制。只读规则面板从当前会话打开。拦截提示放在输入框下方，切换模型不自动提交。批量任务仅在对应行展示等待或限制，主控汇总不抢占焦点。参见 [S01–S05](SCREENS.md#m11)。
