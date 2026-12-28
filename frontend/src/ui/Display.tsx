import './reading.css'
import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
  type PointerEvent,
} from 'react'
import { MoveHorizontal } from 'lucide-react'
import { displayDefaults, type DisplayPreferences, type LocalData } from '../contracts/local.js'
import './display.css'

const DisplayContext = createContext({
  value: displayDefaults,
  preview: (_draft?: DisplayPreferences) => {},
  save: async (_value: DisplayPreferences) => {},
})

export function DisplayProvider({
  initial,
  local,
  children,
}: {
  initial: DisplayPreferences
  local: LocalData
  children: ReactNode
}) {
  const [saved, commit] = useState(initial)
  const [draft, preview] = useState<DisplayPreferences>()
  // Serialize quick successive releases so an older write cannot win.
  const writes = useRef(Promise.resolve())
  function save(value: DisplayPreferences) {
    const task = writes.current
      .then(() => local.SaveDisplay(value))
      .then(() => {
        commit(value)
        preview(undefined)
      })
    writes.current = task.catch(() => {})
    return task
  }
  return (
    <DisplayContext.Provider value={{ value: draft ?? saved, preview, save }}>
      {children}
    </DisplayContext.Provider>
  )
}
export const useDisplay = () => useContext(DisplayContext)

export function displayStyle(p: DisplayPreferences): CSSProperties {
  return {
    '--ui-zoom': p.zoom / 100,
    '--user-rail': p.rail ? p.rail + 'px' : undefined,
  } as CSSProperties
}

export function RailGrip() {
  const { value, save } = useDisplay()
  const [error, report] = useState(false)
  const active = useRef<
    { start: number; left: number; width: number; pointer: number } | undefined
  >(undefined)
  const hint = useRef<HTMLElement>(null)
  const scale = value.zoom / 100
  function width(el: HTMLElement) {
    return Math.round(
      el.parentElement!.querySelector('aside')!.getBoundingClientRect().width / scale,
    )
  }
  function place(e: PointerEvent<HTMLDivElement>) {
    const el = e.currentTarget
    el.style.setProperty(
      '--hint-y',
      Math.min(innerHeight - 104, Math.max(6, e.clientY - 64)) + 'px',
    )
    const drag = active.current
    if (drag && e.pointerId === drag.pointer) {
      const cap = Math.min(420, Math.max(200, Math.floor(innerWidth / scale - 600)))
      drag.width = Math.max(
        200,
        Math.min(cap, Math.round(drag.start + (e.clientX - drag.left) / scale)),
      )
      el.parentElement!.style.setProperty('--drag-rail', drag.width + 'px')
    }
    if (hint.current) hint.current.textContent = (drag?.width ?? width(el)) + ' px'
  }
  async function persist(el: HTMLElement, rail: number) {
    const frame = el.parentElement!
    report(false)
    try {
      await save({ ...value, rail })
    } catch {
      report(true)
    } finally {
      if (!active.current) frame.style.removeProperty('--drag-rail')
    }
  }
  return (
    <>
      <div
        className="rail-grip"
        role="separator"
        aria-label="调整侧边栏宽度"
        aria-orientation="vertical"
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return
          const el = e.currentTarget
          el.setPointerCapture(e.pointerId)
          const start = width(el)
          active.current = { start, left: e.clientX, width: start, pointer: e.pointerId }
          el.dataset.dragging = 'true'
          place(e)
        }}
        onPointerMove={place}
        onPointerEnter={place}
        onPointerUp={(e) => {
          const drag = active.current
          if (!drag || drag.pointer !== e.pointerId) return
          active.current = undefined
          delete e.currentTarget.dataset.dragging
          if (drag.width !== drag.start) void persist(e.currentTarget, drag.width)
          else e.currentTarget.parentElement!.style.removeProperty('--drag-rail')
        }}
        onLostPointerCapture={(e) => {
          if (active.current?.pointer !== e.pointerId) return
          active.current = undefined
          delete e.currentTarget.dataset.dragging
          e.currentTarget.parentElement!.style.removeProperty('--drag-rail')
        }}
        onDoubleClick={(e) => void persist(e.currentTarget, 0)}
        onKeyDown={(e) => {
          if (!['Home', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
          e.preventDefault()
          void persist(
            e.currentTarget,
            e.key === 'Home'
              ? 0
              : Math.min(
                  420,
                  Math.max(200, width(e.currentTarget) + (e.key === 'ArrowLeft' ? -8 : 8)),
                ),
          )
        }}
      >
        <span>
          <MoveHorizontal size={16} />
          <b ref={hint} />
          双击恢复默认
        </span>
      </div>
      {error && (
        <button className="rail-save-error" role="alert" onClick={() => report(false)}>
          侧边栏宽度未保存，点击关闭
        </button>
      )}
    </>
  )
}
