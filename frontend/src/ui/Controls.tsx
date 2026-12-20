import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronRight, Minus, Monitor, Moon, PanelLeft, Square, Sun, X } from 'lucide-react'
import type { desktop } from '../client/desktop.js'
import type { Preferences } from '../contracts/local.js'
import brand from './Argus.svg'

export type Controls = Awaited<ReturnType<typeof desktop>>['controls']
type HeaderProps = {
  controls: Controls
  collapsed: boolean
  busy: boolean
  page: string
  project?: string
  toggle: () => void
  pick: () => void
  overview: () => void
  setup: boolean
}
export function Titlebar({
  controls,
  collapsed,
  busy,
  page,
  project,
  toggle,
  pick,
  overview,
  setup,
}: HeaderProps) {
  const label = collapsed ? '展开项目栏' : '收起项目栏'
  return (
    <header className="titlebar">
      <div className="brand">
        <img src={brand} width="25" height="25" alt="" draggable={false} />
        Argus
        {!setup && (
          <button
            title={label}
            aria-label={label}
            aria-expanded={!collapsed}
            disabled={busy}
            onClick={toggle}
          >
            <PanelLeft size={18} />
          </button>
        )}
      </div>
      {!setup && (
        <div className="crumbs">
          <button onClick={pick}>项目</button>
          {project && (
            <>
              <ChevronRight />
              <button onClick={overview}>{project}</button>
            </>
          )}
          <ChevronRight />
          <b>{page}</b>
        </div>
      )}
      <span className="mock">Mock · 模拟数据</span>
      <div className="caption">
        <button disabled={!controls} aria-label="最小化" onClick={() => controls?.Minimise()}>
          <Minus size={16} />
        </button>
        <button
          disabled={!controls}
          aria-label="最大化或还原"
          onClick={() => controls?.ToggleMaximise()}
        >
          <Square size={12} />
        </button>
        <button
          disabled={!controls || busy}
          aria-label="关闭窗口"
          onClick={() => controls?.Close()}
        >
          <X size={16} />
        </button>
      </div>
    </header>
  )
}

export function Dialog({
  title,
  close,
  children,
  busy = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  busy?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="关闭" disabled={busy} onClick={close}>
          <X size={18} />
        </button>
      </header>
      {children}
    </dialog>
  )
}
const themes = [
  ['system', '跟随系统', Monitor],
  ['light', '浅色', Sun],
  ['dark', '深色', Moon],
] as const
type Theme = Preferences['theme']
export function Appearance({
  theme,
  save,
  close,
  busy,
}: {
  theme: Theme
  save: (t: Theme) => void
  close: () => void
  busy: boolean
}) {
  const [selection, select] = useState(theme)
  return (
    <Dialog title="设置" close={close} busy={busy}>
      <h3>外观</h3>
      <div className="themes">
        {themes.map(([id, label, Icon]) => (
          <button key={id} aria-pressed={id === selection} onClick={() => select(id)}>
            <Icon size={19} />
            {label}
            {id === selection && <Check size={15} />}
          </button>
        ))}
      </div>
      <footer>
        <button onClick={close} disabled={busy}>
          取消
        </button>
        <button className="primary" disabled={busy} onClick={() => save(selection)}>
          应用
        </button>
      </footer>
    </Dialog>
  )
}
