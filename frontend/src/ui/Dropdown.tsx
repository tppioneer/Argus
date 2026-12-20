import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export type Option = { value: string; label: string; description?: string; icon?: ReactNode }
type Props = {
  triggerLabel?: string
  label: string
  heading: string
  prefix?: ReactNode
  value: string
  options: readonly Option[]
  busy: boolean
  select: (value: string) => void
  placement?: 'below' | 'inline'
}

export function Dropdown({
  triggerLabel,
  label,
  heading,
  prefix,
  value,
  options,
  busy,
  select,
  placement = 'inline',
}: Props) {
  const values = options.map((o) => o.value)
  const current = options.find((o) => o.value === value)
  const id = useId()
  const list = useRef<HTMLDivElement>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const open = cursor !== null && !busy && values.length > 0
  const selected = Math.max(0, values.indexOf(value))
  const indexOfCursor = cursor === null ? -1 : values.indexOf(cursor)
  const active = indexOfCursor < 0 ? selected : indexOfCursor

  function move(index: number) {
    setCursor(values[index] ?? null)
    requestAnimationFrame(() => list.current?.children[index]?.scrollIntoView({ block: 'nearest' }))
  }
  function toggle() {
    if (busy) return
    if (open) setCursor(null)
    else move(selected)
  }

  function confirm(next: string) {
    setCursor(null)
    if (!busy && value !== next) select(next)
  }

  // Keep DOM focus on the trigger. Only an explicit choice changes the selection.
  function navigate(event: KeyboardEvent<HTMLButtonElement>) {
    if (busy || event.nativeEvent.isComposing) return
    switch (event.key) {
      case 'ArrowDown':
        move(open ? Math.min(active + 1, values.length - 1) : selected)
        break
      case 'ArrowUp':
        move(open ? Math.max(active - 1, 0) : selected)
        break
      case 'Home':
        move(0)
        break
      case 'End':
        move(values.length - 1)
        break
      case 'Escape':
        setCursor(null)
        break
      case 'Enter':
      case ' ':
        if (!event.repeat) {
          const target = values[active]
          if (open && target) confirm(target)
          else move(selected)
        }
        break
      default:
        return
    }
    event.preventDefault()
  }

  return (
    <div className={'dropdown ' + placement}>
      <button
        type="button"
        className="dropdown-trigger"
        title={current?.description}
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? id + '-' + active : undefined}
        aria-disabled={busy || !values.length}
        disabled={!values.length}
        onKeyDown={navigate}
        onBlur={() => setCursor(null)}
        onClick={toggle}
      >
        {prefix && (
          <>
            {prefix}
            <span className="divider" />
          </>
        )}
        {current?.icon}
        <span className="dropdown-name">
          {triggerLabel ?? current?.label ?? (value || '暂无选项')}
        </span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="dropdown-menu" onMouseDown={(event) => event.preventDefault()}>
          <div className="dropdown-heading">{heading}</div>
          <div role="listbox" aria-label={label} id={id} ref={list}>
            {options.map(({ value: name, label, description, icon }, index) => (
              <div
                key={name}
                id={id + '-' + index}
                role="option"
                aria-selected={value === name}
                className={active === index ? 'highlighted' : undefined}
                onMouseEnter={() => setCursor(name)}
                onClick={() => confirm(name)}
              >
                {icon}
                <span>
                  {label}
                  {description && <small>{description}</small>}
                </span>
                {value === name && <Check size={16} aria-hidden="true" />}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
