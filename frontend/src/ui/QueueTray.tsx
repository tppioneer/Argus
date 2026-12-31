import { useState } from 'react'
import { Check, GripVertical, Pencil, X, Zap } from 'lucide-react'
import { enterToSend } from './enterToSend.js'

type Row = { id: string; text: string; details?: string; locked?: boolean; canGuide?: boolean }
type Props = {
  items: Row[]
  busy: boolean
  readOnly?: boolean
  paused?: boolean
  resume?: () => void
  promote?: (id: string) => void
  remove: (id: string) => void
  edit: (id: string, value: string) => Promise<boolean>
  move: (id: string, to: string) => void
}

export function QueueTray({
  items,
  busy,
  readOnly,
  paused,
  resume,
  promote,
  remove,
  edit,
  move,
}: Props) {
  const [draft, setDraft] = useState<{ id: string; text: string }>()
  const [dragging, drag] = useState('')
  const [over, hover] = useState('')
  if (!items.length) return null
  function clear() {
    drag('')
    hover('')
  }
  return (
    <section className="queued composer-queue" aria-label="排队消息">
      {(paused || resume) && (
        <header>
          {paused ? '队列已暂停' : '已排队'} · {items.length}
          {resume && (
            <button disabled={busy} onClick={resume}>
              继续队列
            </button>
          )}
        </header>
      )}
      <div>
        {items.map(({ id, text, locked, details = '', canGuide }, i) => {
          const editing = draft?.id === id
          const disabled = busy || locked
          const movable = !readOnly && !disabled && !editing && items.length > 1
          const save = async () => {
            if (!disabled && editing && draft.text.trim() && (await edit(id, draft.text)))
              setDraft(undefined)
          }
          return (
            <div
              key={id}
              className="queued-message"
              data-drop={over === id || undefined}
              onDragOver={(e) => {
                if (movable && dragging && dragging !== id) {
                  e.preventDefault()
                  hover(id)
                }
              }}
              onDrop={(e) => {
                if (!movable || !dragging || dragging === id) return
                e.stopPropagation()
                e.preventDefault()
                move(dragging, id)
                clear()
              }}
            >
              <button
                className="queue-grip"
                draggable={movable}
                disabled={!movable}
                title="拖动排序，或按 Alt + ↑ / ↓"
                aria-label={'移动第' + (i + 1) + '条'}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('application/x-argus-queue', id)
                  drag(id)
                }}
                onDragEnd={clear}
                onKeyDown={(e) => {
                  if (!e.altKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return
                  e.preventDefault()
                  const next = items[i + (e.key === 'ArrowUp' ? -1 : 1)]
                  if (next && !next.locked) move(id, next.id)
                }}
              >
                <GripVertical size={15} />
              </button>
              {editing ? (
                <>
                  <textarea
                    autoFocus
                    aria-label="编辑排队消息"
                    value={draft.text}
                    rows={2}
                    readOnly={busy}
                    onChange={(e) => setDraft({ id, text: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape' && !e.nativeEvent.isComposing) setDraft(undefined)
                      else enterToSend(e, save)
                    }}
                  />
                  <button
                    disabled={disabled || !draft.text.trim()}
                    aria-label="保存编辑"
                    onClick={save}
                  >
                    <Check size={15} />
                  </button>
                  <button disabled={busy} aria-label="取消编辑" onClick={() => setDraft(undefined)}>
                    <X size={15} />
                  </button>
                </>
              ) : (
                <>
                  <span title={text + details}>
                    {text}
                    {details}
                  </span>
                  {promote && (
                    <button
                      disabled={disabled || !canGuide}
                      title={!canGuide ? '此消息暂时只能排队' : undefined}
                      onClick={() => promote(id)}
                    >
                      <Zap size={13} />
                      立即引导
                    </button>
                  )}
                  {!readOnly && (
                    <button
                      disabled={disabled || (!!draft && items.some((item) => item.id === draft.id))}
                      title="编辑"
                      aria-label={'编辑第' + (i + 1) + '条'}
                      onClick={() => setDraft({ id, text })}
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                  <button
                    disabled={disabled}
                    aria-label={'移除第' + (i + 1) + '条'}
                    title="移除"
                    onClick={() => remove(id)}
                  >
                    <X size={15} />
                  </button>
                </>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
