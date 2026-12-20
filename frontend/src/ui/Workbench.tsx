import { SearchAll, ProjectName } from './Catalog.js'
import { currentBot } from '../client/bots.js'
import './sessions.css'
import { Space } from './Space.js'
import { Relay } from './Relay.js'
import { useLayoutEffect, useState, useRef } from 'react'
import { InboxView } from './InboxView.js'
import { Thread } from './Thread.js'
import type { ClientState } from '../client/sync.js'
import type { openWorkspace } from '../client/workspace.js'
import type { Preferences } from '../contracts/local.js'
import type { Project, Snapshot } from '../contracts/argus.js'
import { Appearance, Dialog, Titlebar, type Controls } from './Controls.js'
import { Draft, ProjectList, Welcome } from './Workspace.js'

import { Sidebar } from './Sidebar.js'
import { Setup } from './Setup.js'
import { useNavigation } from './useNavigation.js'
import { ProjectPage } from './Sessions.js'

type Props = {
  workspace: Awaited<ReturnType<typeof openWorkspace>>
  state: Snapshot
  transport: ClientState['transport']
  reconnect: () => void
  covers: (seq: number) => Promise<boolean>
  controls: Controls
  candidates: readonly Project[]
}
function useTheme(theme: Preferences['theme']) {
  useLayoutEffect(() => {
    const system = matchMedia('(prefers-color-scheme:dark)')
    const update = () => {
      document.documentElement.dataset.theme =
        theme === 'system' ? (system.matches ? 'dark' : 'light') : theme
    }
    update()
    system.addEventListener('change', update)
    return () => system.removeEventListener('change', update)
  }, [theme])
}

export function Workbench({
  workspace,
  state,
  transport,
  reconnect,
  controls,
  candidates,
  covers,
}: Props) {
  const nav = useNavigation(workspace, state, transport === 'online', covers)
  const {
    prefs,
    project,
    session,
    setup,
    connected,
    disabled,
    configure,
    busy,
    pick,
    panel,
    close,
    agent,
    error,
    reload,
  } = nav
  const [positions] = useState(() => new Map<string, number>())
  const [queries] = useState(() => new Map<string, string>())
  useTheme(prefs.theme)
  const inbox = panel === 'inbox'
  const focus = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (!inbox) return
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        nav.close()
      }
    }
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('keydown', escape)
      const el = focus.current
      requestAnimationFrame(() => {
        if (el?.isConnected) el.focus({ preventScroll: true })
      })
    }
  }, [inbox, nav.show])
  const offline = transport === 'offline'
  const pending = state.sessions.filter((s) => s.pending)
  const missing = prefs.lastSessionId && !session
  const page = !project ? '打开项目' : (session?.title ?? (nav.drafting ? '新建会话' : '项目会话'))
  const overview = () => {
    if (project) nav.choose(project)
  }
  return (
    <div className="window" aria-busy={busy} data-host={controls ? 'windows' : 'preview'}>
      <Titlebar
        controls={controls}
        page={inbox ? '待处理' : nav.bot ? '我的 Bot · ' + currentBot(state).name : page}
        project={inbox || nav.bot ? undefined : project?.name}
        collapsed={prefs.sidebarCollapsed}
        busy={busy}
        toggle={() => configure({ sidebarCollapsed: !prefs.sidebarCollapsed })}
        pick={pick}
        overview={overview}
        setup={setup}
      />
      {setup ? (
        <Setup codex={state.codex} nav={nav} refresh={reconnect} offline={offline} />
      ) : (
        <div className="body">
          {!prefs.sidebarCollapsed && <Sidebar nav={nav} pending={pending.length} state={state} />}
          <main>
            <div
              className="work-content"
              inert={inbox}
              onFocus={(e) => {
                focus.current = e.target
              }}
            >
              {(error || offline || missing) && (
                <div className="notice" role="alert">
                  {error || (offline ? '工作区加载失败，当前显示上次的记录。' : '会话已不可用。')}
                  {nav.unverified && !offline ? (
                    <button disabled={busy} onClick={nav.inspect}>
                      核对结果
                    </button>
                  ) : reload ? (
                    <button onClick={() => location.reload()}>重新加载</button>
                  ) : offline ? (
                    <button onClick={reconnect}>重试</button>
                  ) : missing ? (
                    <button onClick={overview}>返回列表</button>
                  ) : null}
                </div>
              )}
              {nav.bot ? (
                <Relay key={currentBot(state).id} nav={nav} />
              ) : !project ? (
                <Welcome connected={connected} pick={pick} agent={agent} />
              ) : session?.turnId || session?.assignment ? (
                <Thread
                  key={session.id}
                  session={session}
                  project={session.workspace ?? project}
                  positions={positions}
                  nav={nav}
                />
              ) : session || nav.drafting ? (
                <Draft state={state} project={project} nav={nav} />
              ) : (
                <ProjectPage
                  key={project.id}
                  project={project}
                  nav={nav}
                  positions={positions}
                  queries={queries}
                  offline={offline}
                />
              )}
            </div>
            {inbox && <InboxView nav={nav} state={state} />}
          </main>
        </div>
      )}
      {panel === 'space' && <Space nav={nav} />}
      {panel === 'search' && <SearchAll nav={nav} />}
      {(panel === 'projectName' || panel === 'rename') && (
        <ProjectName nav={nav} edit={panel === 'rename'} />
      )}
      {panel === 'settings' && (
        <Appearance
          nav={nav}
          theme={prefs.theme}
          busy={busy}
          close={close}
          save={(theme) => configure({ theme })}
        />
      )}
      {panel === 'picker' && (
        <Dialog title="打开项目" close={close} busy={busy}>
          {error && <p role="alert">{error}</p>}
          <ProjectList
            candidates={[
              ...candidates.map((p) => state.projects.find((s) => s.id === p.id) ?? p),
              ...state.projects.filter((s) => !candidates.some((p) => p.id === s.id)),
            ]}
            choose={nav.choose}
            active={project?.id}
            busy={disabled || transport !== 'online'}
          />
          <button className="new-project" onClick={() => nav.show('projectName')}>
            新建模拟项目
          </button>
        </Dialog>
      )}
    </div>
  )
}
