import { useDisplay, displayStyle, RailGrip } from './Display.js'
import { FocusPolicy } from './Focus.js'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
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
  return (
    <div
      style={displayStyle(value)}
      data-reading={value.style}
      hidden={header.obscured}
      className={header.live ? 'window live' : 'window'}
      data-compact={header.collapsed || undefined}
      aria-busy={header.busy}
      data-host={header.controls ? 'windows' : 'preview'}
      data-source={header.live ? 'live' : 'mock'}
    >
      <Titlebar {...header} />
      {children}
      {!header.setup && !header.collapsed && <RailGrip />}
    </div>
  )
}

function Titlebar({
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
  boardPage,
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
              <button onClick={pick}>项目</button>
              {project && (
                <>
                  <ChevronRight />
                  <button onClick={overview}>{project}</button>
                </>
              )}
              <ChevronRight />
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
        </button>
      )}
      {!setup && !rehearsing && (
        <FocusPolicy continuous={reminder} change={setReminder} busy={busy} compact />
      )}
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
          {live ? '本机 Agent' : 'Mock · 模拟数据'} <ChevronRight size={14} />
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
          aria-label="最大化或还原"
          onClick={() => controls?.ToggleMaximise()}
        >
          <Square size={12} />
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
