import { FocusPolicy } from './Focus.js'
import { ScheduleLog } from './ScheduleLog.js'
import { OpenPreferences } from './Actions.js'
import { OpenCodeSettings } from './Library.js'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Navigation } from './useNavigation.js'
import { AgentIcon } from './Agent.js'
import { agentName, modelsFor, type Agent } from '../client/agents.js'
import type { PoolSettings } from '../contracts/argus.js'
import { optionsFor, modelUsage, poolFor } from '../client/pool.js'
import './pool.css'
import {
  Check,
  ChevronRight,
  History,
  Minus,
  Monitor,
  Moon,
  PanelLeft,
  Square,
  Sun,
  X,
} from 'lucide-react'
import type { desktop } from '../client/desktop.js'
import type { Preferences } from '../contracts/local.js'
import brand from './Argus.svg'

export type Controls = Awaited<ReturnType<typeof desktop>>['controls']
type HeaderProps = {
  reminder: boolean
  setReminder: (value: boolean) => void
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
  reminder,
  setReminder,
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
      {!setup && <FocusPolicy continuous={reminder} change={setReminder} busy={busy} compact />}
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
  drawer = false,
  title,
  close,
  children,
  busy = false,
}: {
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
      <header>
        <h2>
          {drawer && <History size={17} />}
          {title}
        </h2>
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
  nav,
  theme,
  save,
  close,
  busy,
}: {
  nav: Navigation
  theme: Theme
  save: (t: Theme, continuous: boolean) => void
  close: () => void
  busy: boolean
}) {
  const [continuous, setContinuous] = useState(nav.prefs.continuousSummary)
  const [selection, select] = useState(theme)
  const [tools, showTools] = useState(false)
  const [pool, showPool] = useState(false)
  const [agent, selectAgent] = useState<Agent>('codex')
  const [drafts, update] = useState<Partial<Record<Agent, PoolSettings>>>({})
  function settingsFor(id: Agent) {
    const enabled = optionsFor(nav.state, id)
    return (
      drafts[id] ?? {
        enabled,
        limit: Math.min(enabled.length, poolFor(nav.state, id)?.limit ?? enabled.length),
      }
    )
  }
  const codex = settingsFor('codex')
  const openCode = nav.state.openCode ? settingsFor('opencode') : undefined
  const { enabled, limit: count } = settingsFor(agent)
  function adjust(next: string[], limit: number) {
    update((old) => ({
      ...old,
      [agent]: { enabled: next, limit: Math.min(next.length, Math.max(1, limit)) },
    }))
  }
  const invalid = !codex.enabled.length
    ? 'Codex'
    : openCode && !openCode.enabled.length
      ? 'OpenCode'
      : null
  if (tools) return <OpenPreferences nav={nav} />
  if (pool)
    return (
      <Dialog title="Agent 与模型" close={close} busy={busy}>
        <div className="pool-settings">
          <OpenCodeSettings nav={nav} />
          <div className="pool-heading">
            {openCode ? (
              <div className="pool-agents" role="group" aria-label="轮询池">
                {(['codex', 'opencode'] as const).map((id) => (
                  <button key={id} aria-pressed={agent === id} onClick={() => selectAgent(id)}>
                    <AgentIcon id={id} />
                    {agentName(id)} 轮询池
                  </button>
                ))}
              </div>
            ) : (
              <h3>Codex 轮询池</h3>
            )}
            <ScheduleLog state={nav.state} />
          </div>
          <p>自动选择空闲模型。固定会话计入当前占用。</p>
          <div className="pool-models">
            {modelsFor(nav.state, agent).map((id) => (
              <label key={id}>
                <strong>{id}</strong>
                <small>{modelUsage(nav.state, id)}</small>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={id}
                  checked={enabled.includes(id)}
                  onChange={(e) =>
                    adjust(
                      e.target.checked ? [...enabled, id] : enabled.filter((v) => v !== id),
                      count,
                    )
                  }
                />
              </label>
            ))}
          </div>
          <div className="pool-stepper">
            同时分配的任务数
            <button
              aria-label="减少名额"
              disabled={count <= 1}
              onClick={() => adjust(enabled, count - 1)}
            >
              −
            </button>
            <strong>{count}</strong>
            <button
              aria-label="增加名额"
              disabled={count >= enabled.length}
              onClick={() => adjust(enabled, count + 1)}
            >
              +
            </button>
          </div>
          <p>
            {invalid
              ? '请在 ' + invalid + ' 轮询池中至少选择一个模型。'
              : '只影响后续分配。等待确认的任务不占用名额。'}
          </p>
        </div>
        <footer>
          <button onClick={() => showPool(false)} disabled={busy}>
            返回
          </button>
          <button
            className="primary"
            disabled={busy || !!invalid}
            onClick={() => nav.savePool(codex, openCode)}
          >
            保存轮询池
          </button>
        </footer>
      </Dialog>
    )
  return (
    <Dialog title="设置" close={close} busy={busy}>
      <button className="pool-open" disabled={busy} onClick={() => showPool(true)}>
        Agent 与模型 <span>轮询池</span>
        <ChevronRight size={15} />
      </button>
      <button className="pool-open" disabled={busy} onClick={() => showTools(true)}>
        默认打开方式<span>网页和 Markdown</span>
        <ChevronRight size={15} />
      </button>
      <div className="focus-setting">
        <h3>通知与专注</h3>
        <FocusPolicy continuous={continuous} change={setContinuous} busy={busy} />
      </div>
      <p className="focus-note">只在应用内提示。整批任务都在等待时，提前提醒一次。</p>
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
        <button className="primary" disabled={busy} onClick={() => save(selection, continuous)}>
          应用
        </button>
      </footer>
    </Dialog>
  )
}
