import { Gauge, ChevronDown, RotateCcw } from 'lucide-react'
import { useState, useRef, useEffect, useId, type PointerEvent } from 'react'
import type { Installation } from '../client/capabilities.js'
import { useMenuPosition } from './useMenuPosition.js'

const labels = new Map(
  Object.entries({
    none: '关闭',
    off: '关闭',
    disabled: '关闭',
    enabled: '开启',
    on: '开启',
    extra: '极高',
    default: '模型默认',
    minimal: '最低',
    low: '低',
    medium: '中',
    high: '高',
    xhigh: '极高',
    max: '最大',
    ultra: '超高',
    persistent: '持续',
  }),
)

// The model catalog defines both order and membership. Labels are presentation only.
export function effortOptions(
  info: Installation | undefined,
  model: string | undefined,
  rotation: string[],
) {
  if (!info?.Features.Effort || !model) return []
  const automatic = model === 'auto'
  const candidates = automatic ? [...new Set(rotation)] : [model]
  const support = new Map<string, number>()
  for (const id of candidates) {
    const levels = info.Reasoning?.[id]
    if (!Array.isArray(levels)) continue
    for (const level of new Set(levels)) support.set(level, (support.get(level) ?? 0) + 1)
  }
  return Array.from(support, ([value, count]) => ({
    value,
    label: labels.get(value.toLowerCase()) ?? value,
    description: automatic
      ? value + ' · ' + count + '/' + candidates.length + ' 个模型支持'
      : labels.has(value.toLowerCase())
        ? value
        : undefined,
  }))
}

type Props = {
  options?: ReturnType<typeof effortOptions>
  automatic?: boolean
  model?: string
  native?: string
  reason?: string
  value?: string
  busy?: boolean
  select?: (value: string) => void
  retry?: () => void
}
export function EffortPicker({
  options = [],
  automatic,
  model,
  native,
  reason = '本地演示不连接 Agent',
  value,
  busy,
  select,
  retry,
}: Props) {
  const [open, show] = useState(false)
  const [preview, drag] = useState<number>()
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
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
  function close() {
    cancel()
    show(false)
  }
  useMenuPosition(open, button, panel, true)
  useEffect(() => {
    cancel()
  }, [model, ticks, busy])
  useEffect(() => {
    if (!open) return
    function outside(e: Event) {
      if (
        e.target instanceof Node &&
        !button.current?.contains(e.target) &&
        !panel.current?.contains(e.target)
      )
        close()
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        close()
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    document.addEventListener('keydown', escape, true)
    window.addEventListener('blur', close)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      document.removeEventListener('keydown', escape, true)
      window.removeEventListener('blur', close)
    }
  }, [open])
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
  const current = options[selected]?.label || '默认'
  const caption =
    preview === undefined && selected < 0 ? (title ? '默认 · ' + title : '默认') : title
  return (
    <span
      className="effort-picker"
      onKeyDown={(e) => {
        if (open && ['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) {
          e.preventDefault()
          e.stopPropagation()
          step(e.key)
        }
      }}
    >
      <button
        type="button"
        ref={button}
        className="dropdown-trigger"
        aria-label="推理强度"
        disabled={!select && !retry && !options.length}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        title={last < 0 ? reason : current + ' · ' + (automatic ? '轮询偏好' : '下一轮推理强度')}
        onClick={() => (open ? close() : show(true))}
      >
        <Gauge size={15} />
        <span className="dropdown-name">{current}</span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <div
          className="effort-popup"
          id={id}
          role="dialog"
          aria-label="下一轮推理强度"
          popover="manual"
          ref={panel}
        >
          <button
            type="button"
            className="effort-reset"
            title="恢复默认，沿用原生设置"
            aria-label="恢复默认"
            disabled={busy || !value}
            onClick={() => {
              cancel()
              select?.('')
            }}
          >
            <RotateCcw size={15} />
          </button>
          <strong aria-live="polite">{caption}</strong>
          {last >= 0 ? (
            <>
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
              {automatic && (
                <span className="effort-hint">
                  {options[index]?.description || '按各模型原生设置'} · 不支持时沿用默认
                </span>
              )}
            </>
          ) : (
            <span className="effort-hint">
              {reason}
              {retry && (
                <button type="button" onClick={retry}>
                  重新检测
                </button>
              )}
            </span>
          )}
        </div>
      )}
    </span>
  )
}
