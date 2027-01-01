import { Monitor, Copy } from 'lucide-react'
import { WindowSlots } from './WindowSlots.js'
import './caption.css'
import { useDisplay, displayStyle, RailGrip } from './Display.js'
import { FocusPolicy } from './Focus.js'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import './pool.css'
import { ArrowLeft, ChevronRight, History, Search, Minus, PanelLeft, Square, X } from 'lucide-react'
import type { desktop } from '../client/desktop.js'
import brand from './Argus.svg'

export type Controls = Awaited<ReturnType<typeof desktop>>['controls']
type HeaderProps = {
  search?: () => void
  obscured?: boolean
  rehearsal?: () => void
  rehearsing?: boolean
  switchMode?: () => void
  live?: boolean
  minimize: boolean
  reminder: boolean
  setReminder: (value: boolean) => void
  controls: Controls
  collapsed: boolean
  busy: boolean
  assistantBack?: () => void
  boardPage?: { name?: string; back: () => void }
  page: string
  project?: string
  toggle: () => void
  pick: () => void
  overview: () => void
  setup: boolean
}
export function DesktopFrame({ children, ...header }: HeaderProps & { children: ReactNode }) {
  const { value } = useDisplay()
  const [title, setTitle] = useState<HTMLDivElement | null>(null)
  const [tools, setTools] = useState<HTMLDivElement | null>(null)
  const frame = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.ctrlKey &&
        e.key.toLowerCase() === 'k' &&
        !e.altKey &&
        !e.repeat &&
        !e.isComposing &&
        !document.querySelector('dialog[open], .settings-page') &&
        !frame.current?.hidden
      ) {
        const button = frame.current?.querySelector<HTMLButtonElement>('.rail-search:enabled')
        if (button) {
          e.preventDefault()
          button.click()
        }
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  return (
    <div
      ref={frame}
      style={displayStyle(value)}
      data-reading={value.style}
      hidden={header.obscured}
      className={header.live ? 'window live' : 'window'}
      data-compact={header.collapsed || undefined}
      data-setup={header.setup || undefined}
      aria-busy={header.busy}
      data-host={header.controls ? 'windows' : 'preview'}
      data-source={header.live ? 'live' : 'mock'}
    >
      <Titlebar {...header} titleRef={setTitle} toolsRef={setTools} />
      <WindowSlots.Provider value={{ title, tools }}>{children}</WindowSlots.Provider>
      {!header.setup && <RailGrip />}
    </div>
  )
}

function useMaximised(controls: Controls) {
  const [maximised, setMaximised] = useState(false)
  useLayoutEffect(() => {
    if (!controls) return
    let revision = 0
    const refresh = () => {
      const current = ++revision
      void controls
        .IsMaximised()
        .then((value) => {
          if (current === revision) setMaximised(value)
        })
        .catch(() => {}) // The native window may already be closing.
    }
    const events = ['common:WindowMaximise', 'common:WindowUnMaximise', 'common:WindowRestore']
    const listeners = events.map((event) => window.wails.Events?.On(event, refresh))
    window.addEventListener('resize', refresh)
    refresh()
    return () => {
      revision++
      window.removeEventListener('resize', refresh)
      listeners.forEach((off) => off?.())
    }
  }, [controls])
  return maximised
}

function Titlebar({
  titleRef,
  toolsRef,
  search,
  rehearsal,
  rehearsing,
  switchMode,
  live,
  minimize,
  reminder,
  setReminder,
  controls,
  collapsed,
  busy,
  assistantBack,
  boardPage,
  page,
  project,
  toggle,
  pick,
  overview,
  setup,
}: HeaderProps & {
  titleRef: (el: HTMLDivElement | null) => void
  toolsRef: (el: HTMLDivElement | null) => void
}) {
  const maximised = useMaximised(controls)
  const action = maximised ? '还原' : '最大化'
  const label = collapsed ? '展开项目栏' : '收起项目栏'
  return (
    <header
      className="titlebar"
      onDoubleClick={(event) => {
        const target = event.target
        if (!controls || event.button !== 0 || !(target instanceof HTMLElement)) return
        if (!target.matches('.titlebar, .brand, .crumbs, .caption-title, .live-bar, .thread-title'))
          return
        if (getComputedStyle(target).getPropertyValue('--wails-draggable').trim() === 'drag')
          controls.ToggleMaximise()
      }}
    >
      <div className="brand">
        <img src={brand} width="25" height="25" alt="" draggable={false} />
        <span>Argus</span>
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
          {boardPage ? (
            boardPage.name ? (
              <>
                <button
                  className="wb-up"
                  aria-label="返回台面列表"
                  title="返回台面列表"
                  onClick={boardPage.back}
                  disabled={busy}
                >
                  <ArrowLeft /> 工作台
                </button>
                <ChevronRight />
                <b>{boardPage.name}</b>
              </>
            ) : (
              <b>工作台</b>
            )
          ) : (
            <>
              {assistantBack && (
                <button onClick={assistantBack} aria-label="返回原页面">
                  <ArrowLeft size={16} />
                </button>
              )}
              {!project && <button onClick={pick}>项目</button>}
              {project && (
                <>
                  <button className="caption-project" title={project} onClick={overview}>
                    {project}
                  </button>
                </>
              )}
              <span className="slash">/</span>
              <div className="caption-title" ref={titleRef} />
              <b>{page}</b>
            </>
          )}
        </div>
      )}
      {!setup && search && (
        <button
          className="rail-search"
          aria-label="搜索"
          title="全局搜索"
          onClick={search}
          disabled={busy}
        >
          <Search size={16} />
          <span>搜索</span>
          <kbd>Ctrl K</kbd>
        </button>
      )}
      {!setup && !rehearsing && (
        <FocusPolicy continuous={reminder} change={setReminder} busy={busy} compact />
      )}
      <div className="caption-tools" ref={toolsRef} />
      {rehearsal && (
        <button className="rehearsal-toggle" disabled={busy} onClick={rehearsal}>
          {rehearsing ? '退出体验' : 'Mock 体验'}
        </button>
      )}
      {controls && switchMode ? (
        <button
          type="button"
          className="mock"
          disabled={busy}
          onClick={switchMode}
          aria-label={live ? '切换到 Mock' : '使用本机 Agent'}
          title={live ? '切换到 Mock，后台对话继续运行' : '使用本机 Agent'}
        >
          {live ? (
            <Monitor size={15} />
          ) : (
            <>
              Mock · 模拟数据 <ChevronRight size={14} />
            </>
          )}
        </button>
      ) : (
        <span className="mock">Mock · 模拟数据</span>
      )}
      <div className="caption">
        <button disabled={!controls} aria-label="最小化" onClick={() => controls?.Minimise()}>
          <Minus size={16} />
        </button>
        <button
          disabled={!controls}
          aria-label={action}
          title={action}
          onClick={() => controls?.ToggleMaximise()}
        >
          {maximised ? <Copy size={13} /> : <Square size={12} />}
        </button>
        <button
          disabled={!controls || busy}
          aria-label="关闭窗口"
          title={minimize ? '最小化到任务栏' : '退出 Argus'}
          onClick={() => (minimize ? controls?.Minimise() : controls?.Close())}
        >
          <X size={16} />
        </button>
      </div>
    </header>
  )
}

export function Dialog({
  custom = false,
  drawer = false,
  title,
  close,
  children,
  busy = false,
}: {
  custom?: boolean
  drawer?: boolean
  title: string
  close: () => void
  children: ReactNode
  busy?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    element.querySelector<HTMLElement>('[data-initial-focus]')?.focus({ preventScroll: true })
    return () => element.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className={drawer ? 'history-drawer' : undefined}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      {!custom && (
        <header>
          <h2>
            {drawer && <History size={17} />}
            {title}
          </h2>
          <button aria-label="关闭" disabled={busy} onClick={close}>
            <X size={18} />
          </button>
        </header>
      )}
      {children}
    </dialog>
  )
}
