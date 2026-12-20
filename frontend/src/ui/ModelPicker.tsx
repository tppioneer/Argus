import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'

type Props = {
  icon: ReactNode
  model: string
  models: readonly string[]
  busy: boolean
  select: (model: string) => void
}

export function ModelPicker({ icon, model, models, busy, select }: Props) {
  const id = useId()
  const list = useRef<HTMLDivElement>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const open = cursor !== null && !busy && models.length > 0
  const selected = Math.max(0, models.indexOf(model))
  const indexOfCursor = cursor === null ? -1 : models.indexOf(cursor)
  const active = indexOfCursor < 0 ? selected : indexOfCursor

  function move(index: number) {
    setCursor(models[index] ?? null)
    requestAnimationFrame(() => list.current?.children[index]?.scrollIntoView({ block: 'nearest' }))
  }
  function toggle() {
    if (busy) return
    if (open) setCursor(null)
    else move(selected)
  }

  function confirm(value: string) {
    setCursor(null)
    if (!busy && model !== value) select(value)
  }

  // Keep DOM focus on the trigger. Only an explicit choice changes the saved model.
  function navigate(event: KeyboardEvent<HTMLButtonElement>) {
    if (busy || event.nativeEvent.isComposing) return
    switch (event.key) {
      case 'ArrowDown':
        move(open ? Math.min(active + 1, models.length - 1) : selected)
        break
      case 'ArrowUp':
        move(open ? Math.max(active - 1, 0) : selected)
        break
      case 'Home':
        move(0)
        break
      case 'End':
        move(models.length - 1)
        break
      case 'Escape':
        setCursor(null)
        break
      case 'Enter':
      case ' ':
        if (!event.repeat) {
          const target = models[active]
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
    <div className="model-picker">
      <button
        type="button"
        className="model-trigger"
        role="combobox"
        aria-label="固定模型"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? id + '-' + active : undefined}
        aria-disabled={busy || !models.length}
        disabled={!models.length}
        onKeyDown={navigate}
        onBlur={() => setCursor(null)}
        onClick={toggle}
      >
        {icon} Codex <span className="divider" />
        <span className="model-name">{model || '选择模型'}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="model-menu" onMouseDown={(event) => event.preventDefault()}>
          <div className="model-heading">Codex 的模型</div>
          <div role="listbox" aria-label="固定模型" id={id} ref={list}>
            {models.map((name, index) => (
              <div
                key={name}
                id={id + '-' + index}
                role="option"
                aria-selected={model === name}
                className={active === index ? 'highlighted' : undefined}
                onMouseEnter={() => setCursor(name)}
                onClick={() => confirm(name)}
              >
                <span>{name}</span>
                {model === name && <Check size={16} aria-hidden="true" />}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
