import { useMenuPosition } from './useMenuPosition.js'
import { useLayoutEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export type Option = {
  value: string
  label: string
  description?: string
  content?: ReactNode
  hint?: string
  icon?: ReactNode
  disabled?: boolean
}
type Props = {
  side?: ReactNode
  footer?: ReactNode
  embedded?: boolean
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
  side,
  footer,
  embedded = false,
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
  const enabled = options.filter((o) => !o.disabled)
  const values = enabled.map((o) => o.value)
  const current = options.find((o) => o.value === value)
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [pointerAway, setPointerAway] = useState(false)
  const [cursor, setCursor] = useState<string | null>(null)
  // A combined picker stays open while the selected model is saved so its
  // controls can be adjusted in the same interaction.
  const combined = !!side
  const open = cursor !== null && (!busy || combined) && values.length > 0
  const selected = Math.max(0, values.indexOf(value))
  const indexOfCursor = cursor === null ? -1 : values.indexOf(cursor)
  const active = indexOfCursor < 0 ? selected : indexOfCursor

  const rowIndex = options.findIndex((o) => o === enabled[active])
  const anchor = useRef<HTMLButtonElement>(null)
  const editor = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  useMenuPosition(
    open && !embedded,
    editable ? editor : anchor,
    panel,
    side ? '.composer' : undefined,
  )
  useLayoutEffect(() => {
    if (!combined || !open) return
    function dismiss(event: Event) {
      const node = event.target as Node
      if (!anchor.current?.contains(node) && !panel.current?.contains(node)) setCursor(null)
    }
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('focusin', dismiss, true)
    return () => {
      document.removeEventListener('pointerdown', dismiss, true)
      document.removeEventListener('focusin', dismiss, true)
    }
  }, [combined, open])
  useLayoutEffect(() => {
    if ((busy && !combined) || !values.length) setCursor(null)
  }, [busy, combined, values.length])

  function move(index: number) {
    setPointerAway(false)
    setCursor(values[index] ?? null)
    const position = options.findIndex((o) => o === enabled[index])
    requestAnimationFrame(() => {
      const container = list.current
      const row = container?.children[position]
      if (!container || !row) return
      const item = row.getBoundingClientRect()
      const bounds = container.getBoundingClientRect()
      if (item.top < bounds.top) container.scrollTop += item.top - bounds.top
      else if (item.bottom > bounds.bottom) container.scrollTop += item.bottom - bounds.bottom
    })
  }
  function toggle() {
    if (busy) return
    if (open) setCursor(null)
    else move(selected)
  }

  function confirm(next: string) {
    setCursor(side ? next : null)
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
          if (open && target !== undefined) confirm(target)
          else move(selected)
        }
        break
      default:
        return
    }
    event.stopPropagation()
    event.preventDefault()
  }

  return (
    <div
      className={'dropdown ' + placement + (options.some((o) => o.hint) ? ' agent-choices' : '')}
    >
      {editable ? (
        <div ref={editor} className="dropdown-editor">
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
            aria-activedescendant={open ? id + '-' + rowIndex : undefined}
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
          aria-activedescendant={open ? id + '-' + rowIndex : undefined}
          aria-disabled={busy || !values.length}
          disabled={!values.length}
          onKeyDown={navigate}
          onBlur={side ? undefined : () => setCursor(null)}
          onClick={toggle}
        >
          {prefix && (
            <>
              {prefix}
              <span className="divider" />
            </>
          )}
          {!side && current?.icon}
          <span className="dropdown-name">
            {triggerLabel ?? current?.label ?? (value || '暂无选项')}
          </span>
          <ChevronDown size={15} aria-hidden="true" />
        </button>
      )}
      {open && (
        <div
          ref={panel}
          popover={embedded ? undefined : 'manual'}
          className="dropdown-menu"
          onMouseDown={(event) => {
            if (!side || !(event.target as Element).closest('button,[role=slider]'))
              event.preventDefault()
          }}
          onKeyDown={
            side
              ? (event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    event.stopPropagation()
                    setCursor(null)
                    anchor.current?.focus()
                  }
                }
              : undefined
          }
        >
          {side}
          {heading && (
            <div className="dropdown-heading" title={heading}>
              {heading}
            </div>
          )}
          <div
            role="listbox"
            aria-label={label}
            id={id}
            ref={list}
            data-icons={options.some((o) => !!o.icon) || undefined}
            onMouseLeave={() => setPointerAway(true)}
          >
            {options.map(
              ({ value: name, label, description, icon, hint, disabled, content }, index) => (
                <div
                  title={hint ? undefined : label}
                  aria-description={hint}
                  key={name}
                  id={id + '-' + index}
                  role="option"
                  aria-selected={value === name}
                  aria-disabled={disabled || busy || undefined}
                  className={rowIndex === index ? 'highlighted' : undefined}
                  onMouseEnter={() => {
                    if (disabled) return
                    setPointerAway(false)
                    setCursor(name)
                  }}
                  onClick={() => !busy && !disabled && confirm(name)}
                >
                  {icon}
                  <span className="option-label">
                    {content ?? label}
                    {description && (
                      <small title={hint ? undefined : description}>{description}</small>
                    )}
                  </span>
                  {value === name && (
                    <Check className="option-check" size={16} aria-hidden="true" />
                  )}
                </div>
              ),
            )}
          </div>
          {footer}
          {enabled[active]?.hint && (
            <div
              role="tooltip"
              className="choice-hint"
              style={{ visibility: pointerAway ? 'hidden' : 'visible' }}
            >
              {enabled[active]?.hint}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
