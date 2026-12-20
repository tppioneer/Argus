import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import {
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Filter,
  Info,
  Search,
  Undo2,
  X,
} from 'lucide-react'
import { AgentIcon, Button } from './Foundation'
import './controls.css'

interface SearchInputProps {
  label: string
  value: string
  onChange: (value: string) => void
}

export function SearchInput({ label, value, onChange }: SearchInputProps) {
  const input = useRef<HTMLInputElement>(null)
  function clear() {
    onChange('')
    input.current?.focus()
  }
  return (
    <div className="au-search">
      <Search aria-hidden="true" />
      <input
        ref={input}
        aria-label={label}
        value={value}
        placeholder={label}
        onChange={(event) => onChange(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (value && event.key === 'Escape' && !event.nativeEvent.isComposing) {
            event.stopPropagation()
            clear()
          }
        }}
      />
      {value && (
        <button type="button" aria-label="清空搜索" onClick={clear}>
          <X aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

export interface FilterItem {
  id: string
  label: string
  icon?: string
  monochrome?: boolean
  count?: number
}

interface AgentFilterProps {
  items: readonly FilterItem[]
  value: string
  onSelect: (id: string) => void
}

/** A controlled single-select list. The first item can represent all agents. */
export function AgentFilter({ items, value, onSelect }: AgentFilterProps) {
  const parent = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()
  const [expanded, expand] = useState(false)
  const [cursor, setCursor] = useState(0)
  const selected = items.find((item) => item.id === value) ?? items[0]
  const index = selected ? items.indexOf(selected) : 0
  const active = Math.min(cursor, items.length - 1)
  const open = expanded && selected !== undefined

  useEffect(() => {
    if (!open) return
    list.current?.focus({ preventScroll: true })
    function outside(event: PointerEvent) {
      if (!parent.current?.contains(event.target as Node)) expand(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  function show() {
    setCursor(index)
    expand(true)
  }
  function close(item?: FilterItem) {
    expand(false)
    trigger.current?.focus({ preventScroll: true })
    if (item) onSelect(item.id)
  }
  function press(event: KeyboardEvent<HTMLDivElement>) {
    const key = event.key
    if (key === 'ArrowDown') setCursor((active + 1) % items.length)
    else if (key === 'ArrowUp') setCursor((active + items.length - 1) % items.length)
    else if (key === 'Home') setCursor(0)
    else if (key === 'End') setCursor(items.length - 1)
    else if (key === 'Enter' || key === ' ') close(items[active])
    else if (key === 'Escape') close()
    else return
    event.preventDefault()
    event.stopPropagation()
  }
  function mark(item?: FilterItem) {
    return item?.icon ? (
      <AgentIcon
        name={item.label}
        src={item.icon}
        size={16}
        monochrome={item.monochrome}
        decorative
      />
    ) : (
      <Filter aria-hidden="true" />
    )
  }
  return (
    <div
      ref={parent}
      className="au-filter"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) expand(false)
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="au-filter-trigger"
        data-filtered={index > 0 || undefined}
        disabled={!selected}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => (open ? close() : show())}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            show()
          }
        }}
      >
        {mark(selected)}
        {selected?.label ?? '无可用 Agent'}
        <ChevronDown aria-hidden="true" />
      </button>
      {open && (
        <div
          className="au-options"
          role="listbox"
          tabIndex={-1}
          ref={list}
          id={id}
          aria-label="按 Agent 筛选"
          aria-activedescendant={id + '-' + active}
          onKeyDown={press}
        >
          {items.map((item, i) => (
            <div
              role="option"
              key={item.id}
              id={id + '-' + i}
              aria-selected={item.id === selected.id}
              data-active={i === active || undefined}
              onPointerMove={() => setCursor(i)}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => close(item)}
            >
              {mark(item)}
              {item.label}
              <small>{item.count}</small>
              {item.id === selected.id ? <Check aria-hidden="true" /> : <i />}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

interface ToggleProps {
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}

export function Toggle({ label, checked, disabled, onChange }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      className="au-toggle"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    />
  )
}

export type Tone = 'info' | 'success' | 'warning' | 'danger'
const glyphs = { info: Info, success: CircleCheck, warning: CircleAlert, danger: CircleAlert }

export function StatusTag({ tone, children }: { tone: Tone; children: ReactNode }) {
  const Glyph = glyphs[tone]
  return (
    <span className="au-status" data-tone={tone}>
      <Glyph aria-hidden="true" />
      {children}
    </span>
  )
}

interface ToastProps {
  tone?: Tone
  children: ReactNode
  onUndo?: () => void
  onClose: () => void
}

/** Does not steal focus or decide how long the recovery action is available. */
export function Toast({ tone = 'success', children, onUndo, onClose }: ToastProps) {
  const Glyph = glyphs[tone]
  return (
    <div className="au-toast" data-tone={tone}>
      <Glyph aria-hidden="true" />
      <span role="status">{children}</span>
      {onUndo && (
        <button type="button" onClick={onUndo}>
          <Undo2 aria-hidden="true" />
          撤销
        </button>
      )}
      <button type="button" aria-label="关闭提示" onClick={onClose}>
        <X aria-hidden="true" />
      </button>
    </div>
  )
}

interface DialogProps {
  title: string
  open: boolean
  children: ReactNode
  onCancel: () => void
  onConfirm: () => void
  confirmLabel: string
  disabled?: boolean
  dangerous?: boolean
}

/** A modal for explicit user actions only. The caller controls when to open and close it. */
export function Dialog({
  title,
  open,
  children,
  onCancel,
  onConfirm,
  confirmLabel,
  disabled,
  dangerous,
}: DialogProps) {
  const id = useId()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = ref.current
    if (!open || !element) return
    element.showModal()
    return () => element.close()
  }, [open])
  return (
    <dialog
      className="au-dialog"
      aria-labelledby={id}
      ref={ref}
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
    >
      <div className="au-dialog-title">
        <strong id={id}>{title}</strong>
        <button type="button" aria-label="关闭" onClick={onCancel}>
          <X aria-hidden="true" />
        </button>
      </div>
      <div className="au-dialog-content">{children}</div>
      <div className="au-dialog-actions">
        <Button variant="secondary" onClick={onCancel}>
          取消
        </Button>
        <Button variant={dangerous ? 'danger' : 'primary'} disabled={disabled} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  )
}

export interface Choice {
  id: string
  label: string
  hint?: string
}

interface ChoicesProps {
  label: string
  options: readonly Choice[]
  value?: string
  onSelect: (answer: string) => void
}

export function ChoiceGroup({ label, options, value, onSelect }: ChoicesProps) {
  const name = useId()
  return (
    <fieldset className="au-choices">
      <legend>{label}</legend>
      {options.map((option) => (
        <label key={option.id}>
          <input
            name={name}
            type="radio"
            checked={option.id === value}
            onChange={() => onSelect(option.id)}
          />
          {option.label}
          {option.hint && <small>{option.hint}</small>}
        </label>
      ))}
    </fieldset>
  )
}
