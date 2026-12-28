import { useSyncExternalStore } from 'react'
import type { DisplayPreferences } from '../contracts/local.js'

function subscribe(resize: () => void) {
  window.addEventListener('resize', resize)
  return () => window.removeEventListener('resize', resize)
}
const automaticRail = () => (innerWidth <= 1160 ? 224 : 266)

const readings = [
  ['compact', '紧凑', 14, 22.75],
  ['balanced', '均衡', 15, 24.375],
  ['large', '大字', 16, 26],
] as const
const startup = [
  ['last', '记住上次'],
  ['fixed', '指定大小'],
  ['max', '最大化'],
] as const
const note = {
  last: '首次使用 1340 × 836，之后记住上次大小',
  fixed: '下次启动时应用，自动适应屏幕工作区',
  max: '下次启动时铺满可用工作区',
}

export function sizeError(value: DisplayPreferences) {
  if (value.open !== 'fixed') return ''
  const valid = (n: number, min: number) => Number.isInteger(n) && n >= min && n <= 2147483647
  return valid(value.width, 1000) && valid(value.height, 600)
    ? ''
    : '请输入至少 1000 × 600 的整数尺寸'
}

export function DisplaySettings({
  value: p,
  change,
}: {
  value: DisplayPreferences
  change: (p: DisplayPreferences) => void
}) {
  const update = (patch: Partial<DisplayPreferences>) => change({ ...p, ...patch })
  const automatic = useSyncExternalStore(subscribe, automaticRail)
  const rail = p.rail || automatic
  const [, , fontSize, line] = readings.find(([key]) => key === p.style) ?? readings[1]
  return (
    <div className="display-settings">
      <h3>阅读排版</h3>
      <div className="reading-options" role="group" aria-label="阅读排版">
        {readings.map(([key, name, font, height]) => (
          <button
            key={key}
            aria-label={name}
            aria-pressed={p.style === key}
            onClick={() => update({ style: key })}
          >
            <b>{name}</b>
            <small>
              {font} / {key === 'balanced' ? '24.4' : height}
            </small>
          </button>
        ))}
      </div>
      <div className="reading-sample" style={{ fontSize, lineHeight: line + 'px' }}>
        <strong>返回列表时保留筛选条件</strong>
        <span>从地址栏读取页码和筛选项，避免重复加载。</span>
      </div>
      <h3>界面布局</h3>
      <div className="display-group">
        <div className="display-line">
          <div>
            <b>界面缩放</b>
            <small>同时调整菜单、对话和输入框</small>
          </div>
          <div className="display-segment" role="group" aria-label="界面缩放">
            {([90, 100, 110, 125] as const).map((zoom) => (
              <button key={zoom} aria-pressed={p.zoom === zoom} onClick={() => update({ zoom })}>
                {zoom}%
              </button>
            ))}
          </div>
        </div>
        <div className="display-line">
          <div>
            <b>侧边栏宽度</b>
            <small>拖动右边缘调整，双击恢复默认</small>
          </div>
          <div className="rail-adjust">
            <input
              aria-label="侧边栏宽度"
              type="range"
              min="200"
              max="420"
              value={rail}
              onChange={(e) => update({ rail: e.currentTarget.valueAsNumber })}
            />
            <output>{rail} px</output>
            <button aria-pressed={p.rail === 0} onClick={() => update({ rail: 0 })}>
              自动
            </button>
          </div>
        </div>
      </div>
      <h3>启动窗口</h3>
      <div className="display-group">
        <div className="display-line">
          <div>
            <b>打开时的大小</b>
            <small>{note[p.open]}</small>
          </div>
          <div className="display-segment" role="group" aria-label="启动窗口">
            {startup.map(([open, name]) => (
              <button
                key={open}
                aria-pressed={p.open === open}
                onClick={() => update(sizeError(p) ? { open, width: 1440, height: 900 } : { open })}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
        {p.open === 'fixed' && (
          <div className="display-dimensions">
            <label>
              宽度
              <input
                aria-label="窗口宽度"
                type="number"
                min="1000"
                value={p.width || ''}
                onChange={(e) => update({ width: Number(e.target.value) })}
              />
            </label>
            ×
            <label>
              高度
              <input
                aria-label="窗口高度"
                type="number"
                min="600"
                value={p.height || ''}
                onChange={(e) => update({ height: Number(e.target.value) })}
              />
            </label>
            <button
              onClick={() =>
                update({ width: Math.max(1000, innerWidth), height: Math.max(600, innerHeight) })
              }
            >
              使用当前大小
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
