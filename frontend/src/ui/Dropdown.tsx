import { useLayoutEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export type Option = {
  value: string
  label: string
  description?: string
  hint?: string
  icon?: ReactNode
}
type Props = {
  editable?: boolean
  triggerLabel?: ReactNode
  label: string
  heading: string
  prefix?: ReactNode
  value: string
  options: readonly Option[]
  busy: boolean
  select: (value: string) => void
  placement?: 'below' | 'inline' | 'floating'
}

export function Dropdown({
  editable,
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
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [pointerAway, setPointerAway] = useState(false)
  const [cursor, setCursor] = useState<string | null>(null)
  const open = cursor !== null && !busy && values.length > 0
  const selected = Math.max(0, values.indexOf(value))
  const indexOfCursor = cursor === null ? -1 : values.indexOf(cursor)
  const active = indexOfCursor < 0 ? selected : indexOfCursor

  const anchor = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    if (!open || placement !== 'floating') return
    const el = anchor.current,
      menu = list.current?.parentElement
    if (!el || !menu) return
    const place = () => {
      const rect = el.getBoundingClientRect()
      menu.style.left =
        Math.max(8, Math.min(rect.left, window.innerWidth - menu.offsetWidth - 8)) + 'px'
      menu.style.top =
        Math.max(
          8,
          rect.bottom + menu.offsetHeight + 12 > window.innerHeight
            ? rect.top - menu.offsetHeight - 4
            : rect.bottom + 4,
        ) + 'px'
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, placement])

  function move(index: number) {
    setPointerAway(false)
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

  // Keyboard navigation keeps focus on the trigger or editable input.
  function navigate(event: KeyboardEvent<HTMLButtonElement | HTMLInputElement>) {
    if (busy || event.nativeEvent.isComposing) return
    if (editable && !open && !['ArrowUp', 'ArrowDown'].includes(event.key)) return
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
        if (!open) return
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
    <div
      className={'dropdown ' + placement + (options.some((o) => o.hint) ? ' agent-choices' : '')}
    >
      {editable ? (
        <div className="dropdown-editor">
          {prefix}
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-autocomplete="none"
            spellCheck={false}
            autoComplete="off"
            placeholder="选择或输入分支名"
            aria-label={label}
            aria-expanded={open}
            aria-controls={open ? id : undefined}
            aria-activedescendant={open ? id + '-' + active : undefined}
            disabled={busy}
            value={value}
            onChange={(e) => {
              setCursor(null)
              select(e.target.value)
            }}
            onKeyDown={navigate}
            onBlur={() => setCursor(null)}
          />
          <button
            type="button"
            aria-label={'选择' + label}
            aria-expanded={open}
            disabled={busy}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              input.current?.focus()
              toggle()
            }}
          >
            <ChevronDown size={15} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          ref={anchor}
          className="dropdown-trigger"
          title={
            current?.hint ||
            (current?.description ? current.label + ' · ' + current.description : current?.label)
          }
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
      )}
      {open && (
        <div className="dropdown-menu" onMouseDown={(event) => event.preventDefault()}>
          <div className="dropdown-heading">{heading}</div>
          <div
            role="listbox"
            aria-label={label}
            id={id}
            ref={list}
            onMouseLeave={() => setPointerAway(true)}
          >
            {options.map(({ value: name, label, description, icon, hint }, index) => (
              <div
                title={hint ? undefined : label}
                aria-description={hint}
                key={name}
                id={id + '-' + index}
                role="option"
                aria-selected={value === name}
                className={active === index ? 'highlighted' : undefined}
                onMouseEnter={() => {
                  setPointerAway(false)
                  setCursor(name)
                }}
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
          {options[active]?.hint && (
            <div
              role="tooltip"
              className="choice-hint"
              style={{ visibility: pointerAway ? 'hidden' : 'visible' }}
            >
              {options[active]?.hint}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
