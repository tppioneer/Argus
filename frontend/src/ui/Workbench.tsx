import { useLayoutEffect, useState } from 'react'
import { FolderPlus, Inbox, Plus, Settings, SquarePen } from 'lucide-react'
import type { ClientState } from '../client/sync.js'
import type { openWorkspace } from '../client/workspace.js'
import type { Preferences } from '../contracts/local.js'
import type { Project, Session, Snapshot } from '../contracts/argus.js'
import { Appearance, Dialog, Titlebar, type Controls } from './Controls.js'
import { CodexIcon, Draft, ProjectIcon, ProjectList, Restored, Welcome } from './Workspace.js'

type Props = {
  workspace: Awaited<ReturnType<typeof openWorkspace>>
  state: Snapshot
  transport: ClientState['transport']
  reconnect: () => void
  controls: Controls
  candidates: readonly Project[]
}
type Panel = 'settings' | 'picker' | 'agent' | 'inbox' | null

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
  const [prefs, setPrefs] = useState(() => workspace.preferences)
  const [panel, show] = useState<Panel>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  useTheme(prefs.theme)
  const project = state.projects.find((p) => p.id === prefs.lastProjectId) ?? state.projects[0]
  const session = state.sessions.find(
    (s) => s.id === prefs.lastSessionId && s.projectId === project?.id,
  )
  const { models, status } = state.codex
  const connected = status === 'connected'
  const model = models.includes(prefs.lastModelId) ? prefs.lastModelId : (models[0] ?? '')
  const pending = state.sessions.filter((s) => s.pending)
  const page = session?.title ?? (project ? '新建会话' : '打开项目')
  const close = () => show(null)
  const pick = () => show('picker')
  const agent = () => show('agent')

  async function change(work: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try {
      await work()
      close()
    } catch {
      close()
      setError('未能确认本地保存结果，请重新加载工作区。')
    } finally {
      setBusy(false)
    }
  }
  async function save(patch: Partial<Preferences>) {
    await workspace.savePreferences({ ...prefs, ...patch })
    setPrefs(workspace.preferences)
  }
  function choose(p: Project) {
    void change(async () => {
      const result = await workspace.port.dispatch({
        type: 'openProject',
        path: p.path,
        commandId: crypto.randomUUID(),
      })
      if (!result.ok) throw new Error(result.error.message)
      await save({ lastProjectId: p.id, lastSessionId: '', lastModelId: model })
    })
  }
  function connect() {
    void change(async () => {
      const result = await workspace.port.dispatch({
        type: 'connect',
        commandId: crypto.randomUUID(),
      })
      if (!result.ok) throw new Error(result.error.message)
    })
  }
  const locate = (s: Session) =>
    void change(() =>
      save({ lastProjectId: s.projectId, lastSessionId: s.id, lastModelId: s.modelId }),
    )
  function newDraft() {
    if (!project) return pick()
    if (session) void change(() => save({ lastSessionId: '', lastProjectId: project.id }))
    else document.querySelector('textarea')?.focus()
  }
  return (
    <div className="window" aria-busy={busy} data-host={controls ? 'windows' : 'preview'}>
      <Titlebar
        controls={controls}
        page={page}
        project={project?.name}
        collapsed={prefs.sidebarCollapsed}
        busy={busy}
        toggle={() => void change(() => save({ sidebarCollapsed: !prefs.sidebarCollapsed }))}
        pick={pick}
      />
      <div className="body">
        {!prefs.sidebarCollapsed && (
          <aside aria-label="项目栏">
            <nav>
              <button className={!session ? 'active' : ''} onClick={newDraft}>
                <SquarePen size={18} />
                新建会话
              </button>
              <button onClick={() => show('inbox')}>
                <Inbox size={18} />
                待处理{pending.length > 0 && <b>{pending.length}</b>}
              </button>
            </nav>
            <div className="tree">
              <div className="label">
                项目
                <button title="添加项目" aria-label="添加项目" onClick={pick}>
                  <Plus size={16} />
                </button>
              </div>
              {!state.projects.length && (
                <button className="add" onClick={pick}>
                  <FolderPlus size={16} />
                  添加项目
                </button>
              )}
              {state.projects.map((p) => (
                <div key={p.id}>
                  <button
                    className={project?.id === p.id && !session ? 'active' : ''}
                    title={p.path}
                    disabled={busy}
                    onClick={() => choose(p)}
                  >
                    <ProjectIcon id={p.id} />
                    {p.name}
                    <small>{p.branch}</small>
                  </button>
                  {state.sessions
                    .filter((s) => s.projectId === p.id)
                    .map((s) => (
                      <button
                        key={s.id}
                        className={'thread ' + (s.id === session?.id ? 'active' : '')}
                        onClick={() => locate(s)}
                      >
                        <CodexIcon size={15} />
                        <span>{s.title}</span>
                      </button>
                    ))}
                </div>
              ))}
              <div className="label">{connected ? '已接入的 Agent' : '可接入的 Agent'}</div>
              <button className="agent" onClick={agent}>
                <CodexIcon />
                Codex
                {connected ? (
                  <>
                    <em>默认</em>
                    <i />
                  </>
                ) : (
                  <small>接入</small>
                )}
              </button>
            </div>
            <footer className="profile">
              <span className="userpic" />
              Alex Chen
              <button title="设置" aria-label="设置" onClick={() => show('settings')}>
                <Settings size={18} />
              </button>
            </footer>
          </aside>
        )}
        <main>
          {(error || transport === 'offline') && (
            <div className="notice" role="alert">
              {error || '连接中断'}
              <button onClick={error ? () => location.reload() : reconnect}>
                {error ? '重新加载' : '重新连接'}
              </button>
            </div>
          )}
          {!project ? (
            <Welcome connected={connected} pick={pick} agent={agent} />
          ) : session ? (
            <Restored session={session} />
          ) : (
            <Draft
              project={project}
              pick={pick}
              model={model}
              models={models}
              select={(lastModelId) => void change(() => save({ lastModelId }))}
              busy={busy}
              connected={connected}
              agent={agent}
              text={drafts[project.id] ?? ''}
              edit={(value) => setDrafts((old) => ({ ...old, [project.id]: value }))}
            />
          )}
        </main>
      </div>
      {panel === 'settings' && (
        <Appearance
          theme={prefs.theme}
          busy={busy}
          close={close}
          save={(theme) => void change(() => save({ theme }))}
        />
      )}
      {panel === 'picker' && (
        <Dialog title="打开项目" close={close} busy={busy}>
          <ProjectList
            candidates={candidates}
            choose={choose}
            active={project?.id}
            busy={busy || transport !== 'online'}
          />
        </Dialog>
      )}
      {panel === 'agent' && (
        <Dialog title="Codex" close={close} busy={busy}>
          <p className="subtitle">Mock · 模拟数据</p>
          <p>
            {connected
              ? '已接入 Codex，可使用 ' + models.join('、') + '。'
              : '本次仅接入模拟 Codex，不会启动本机程序。'}
          </p>
          <footer>
            {connected ? (
              <button className="primary" onClick={close}>
                完成
              </button>
            ) : (
              <button
                className="primary"
                disabled={busy || transport !== 'online' || status !== 'available'}
                onClick={connect}
              >
                连接 Codex
              </button>
            )}
          </footer>
        </Dialog>
      )}
      {panel === 'inbox' && (
        <Dialog title="待处理" close={close} busy={busy}>
          {pending.length ? (
            <div className="list">
              {pending.map((s) => (
                <button key={s.id} onClick={() => locate(s)}>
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
