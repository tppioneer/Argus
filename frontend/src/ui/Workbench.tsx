import { useLayoutEffect, useState } from 'react'
import { Inbox } from 'lucide-react'
import type { ClientState } from '../client/sync.js'
import type { openWorkspace } from '../client/workspace.js'
import type { Preferences } from '../contracts/local.js'
import type { Project, Snapshot } from '../contracts/argus.js'
import { Appearance, Dialog, Titlebar, type Controls } from './Controls.js'
import { CodexIcon, Draft, ProjectList, Welcome } from './Workspace.js'

import { Sidebar } from './Sidebar.js'
import { Setup } from './Setup.js'
import { useNavigation } from './useNavigation.js'
import { ProjectPage, Thread } from './Sessions.js'
import './sessions.css'

type Props = {
  workspace: Awaited<ReturnType<typeof openWorkspace>>
  state: Snapshot
  transport: ClientState['transport']
  reconnect: () => void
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

export function Workbench({ workspace, state, transport, reconnect, controls, candidates }: Props) {
  const nav = useNavigation(workspace, state, transport === 'online')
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
        page={page}
        project={project?.name}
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
            {(error || offline || missing) && (
              <div className="notice" role="alert">
                {error || (offline ? '工作区加载失败，当前显示上次的记录。' : '会话已不可用。')}
                {reload ? (
                  <button onClick={() => location.reload()}>重新加载</button>
                ) : offline ? (
                  <button onClick={reconnect}>重试</button>
                ) : missing ? (
                  <button onClick={overview}>返回列表</button>
                ) : null}
              </div>
            )}
            {!project ? (
              <Welcome connected={connected} pick={pick} agent={agent} />
            ) : session?.turnId ? (
              <Thread key={session.id} session={session} project={project} positions={positions} />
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
          </main>
        </div>
      )}
      {panel === 'settings' && (
        <Appearance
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
            candidates={candidates}
            choose={nav.choose}
            active={project?.id}
            busy={disabled || transport !== 'online'}
          />
        </Dialog>
      )}
      {panel === 'inbox' && (
        <Dialog title="待处理" close={close} busy={busy}>
          {pending.length ? (
            <div className="list">
              {pending.map((s) => (
                <button key={s.id} disabled={disabled} onClick={() => nav.locate(s)}>
                  <CodexIcon />
                  <span>
                    {s.title}
                    <small>{state.projects.find((p) => p.id === s.projectId)?.path}</small>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty">
              <Inbox size={30} />
              暂无待处理事项
            </div>
          )}
        </Dialog>
      )}
    </div>
  )
}
