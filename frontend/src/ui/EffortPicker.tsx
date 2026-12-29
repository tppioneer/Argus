import { Gauge } from 'lucide-react'
import type { Installation } from '../client/capabilities.js'
import { Dropdown } from './Dropdown.js'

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
  reason?: string
  value?: string
  busy?: boolean
  select?: (value: string) => void
}

export function EffortPicker({
  options = [],
  automatic,
  reason = '本地演示不连接 Agent',
  value,
  busy,
  select,
}: Props) {
  const available = options.length > 0
  return (
    <span className="effort-picker">
      <Dropdown
        label="推理强度"
        heading={automatic ? '轮询偏好 · 不支持时沿用原生设置' : '下一轮推理强度'}
        placement="floating"
        prefix={<Gauge size={15} aria-hidden="true" />}
        options={[
          {
            label: '默认',
            value: '',
            description: available ? '沿用原生设置' : '推理强度 · ' + reason,
            disabled: !available,
          },
          ...options,
        ]}
        value={value ?? ''}
        busy={!!busy || !available}
        select={(v) => select?.(v)}
      />
    </span>
  )
}
