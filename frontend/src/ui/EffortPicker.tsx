import { RotateCcw } from 'lucide-react'
import { useState, useRef, useEffect, type PointerEvent } from 'react'
const labels = new Map(
  Object.entries({
    none: '关闭',
    off: '关闭',
    disabled: '关闭',
    enabled: '开启',
    on: '开启',
    extra: '极高',
    default: '默认',
    minimal: '最低',
    low: '低',
    medium: '中',
    high: '高',
    xhigh: '极高',
    max: '最高',
    ultra: 'Ultra',
    persistent: '持续',
  }),
)

export function effortOptions(levels?: readonly string[]) {
  return Array.from(new Set(levels), (value) => ({
    value,
    label: labels.get(value.toLowerCase()) ?? value,
  }))
}

type Props = {
  options?: ReturnType<typeof effortOptions>
  model?: string
  native?: string
  reason?: string
  overridden?: boolean
  value?: string
  busy?: boolean
  select?: (value: string) => void
  retry?: () => void
}
export function EffortPicker({
  options = [],
  model,
  native,
  reason,
  value,
  overridden,
  busy,
  select,
  retry,
}: Props) {
  const [preview, drag] = useState<number>()
  const rail = useRef<HTMLDivElement>(null)
  const pointer = useRef<number | undefined>(undefined)
  const selected = options.findIndex((o) => o.value === value)
  const marked = selected >= 0 ? selected : options.findIndex((o) => o.value === native)
  const index = preview ?? marked
  const last = options.length - 1
  const level = options[index]?.value.toLowerCase()
  const shimmer = level === 'ultra' || level === 'persistent' || (last > 0 && index === last)
  const title = options[index]?.label
  const ticks = JSON.stringify(options.map((o) => o.value))
  function cancel() {
    pointer.current = undefined
    drag(undefined)
  }
  useEffect(cancel, [model, ticks, busy])
  const offset = (i: number) => (last === 0 ? '50%' : (i / last) * 100 + '%')
  function at(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    return Math.min(last, Math.max(0, Math.round(((e.clientX - box.left) / box.width) * last)))
  }
  function step(key: string) {
    if (busy || last < 0 || pointer.current !== undefined) return
    const next =
      key === 'Home'
        ? 0
        : key === 'End'
          ? last
          : key === 'ArrowLeft'
            ? Math.max(0, marked < 0 ? last : marked - 1)
            : Math.min(last, marked + 1)
    select?.(options[next]!.value)
  }
  const caption = preview === undefined && selected < 0 ? '默认' : title
  return (
    <div
      className="effort-inline"
      onKeyDown={(e) => {
        if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) {
          e.preventDefault()
          e.stopPropagation()
          step(e.key)
        }
      }}
    >
      <div className="effort-title">
        {options.every((o) => o.label === '开启' || o.label === '关闭') && last >= 0
          ? '思考模式'
          : '思考强度'}
        <strong aria-live="polite">{last === 0 ? title : caption}</strong>
        {last > 0 && (
          <button
            type="button"
            className="effort-reset"
            title="恢复此模型的默认设置"
            aria-label="恢复默认"
            disabled={busy || !overridden}
            onClick={() => {
              cancel()
              select?.('')
            }}
          >
            <RotateCcw size={15} />
          </button>
        )}
      </div>
      {last > 0 ? (
        <div
          ref={rail}
          className="effort-rail"
          role="slider"
          tabIndex={0}
          aria-label="选择推理强度"
          aria-disabled={busy}
          aria-valuemin={marked < 0 ? 0 : 1}
          aria-valuemax={options.length}
          aria-valuenow={index + 1}
          aria-valuetext={caption}
          onPointerDown={(e) => {
            if (busy || e.button !== 0 || pointer.current !== undefined) return
            e.preventDefault()
            e.currentTarget.focus()
            e.currentTarget.setPointerCapture(e.pointerId)
            pointer.current = e.pointerId
            drag(at(e))
          }}
          onPointerMove={(e) => {
            if (pointer.current === e.pointerId) drag(at(e))
          }}
          onLostPointerCapture={cancel}
          onPointerCancel={cancel}
          onPointerUp={(e) => {
            if (e.pointerId !== pointer.current) return
            const choice = options[at(e)]
            cancel()
            if (!busy && choice) select?.(choice.value)
          }}
        >
          <i className="effort-track" data-shimmer={shimmer || undefined}>
            {index >= 0 && <i style={{ width: offset(index) }} />}
          </i>
          {options.map((o, i) => (
            <span
              key={o.value}
              className="effort-dot"
              data-filled={i < index || undefined}
              data-value={o.value}
              title={o.label}
              style={{ left: offset(i) }}
            />
          ))}
          {index >= 0 && <i className="effort-thumb" style={{ left: offset(index) }} />}
        </div>
      ) : last < 0 ? (
        <span className="effort-hint">
          {reason}
          {retry && (
            <button type="button" onClick={retry}>
              重新检测
            </button>
          )}
        </span>
      ) : null}
    </div>
  )
}
