import { ThreadTools } from './WorkbenchRail.js'
import { useEffect, useState } from 'react'
import {
  Pin,
  PinOff,
  Archive,
  History,
  List,
  FolderInput,
  Search,
  ChevronRight,
  Eye,
  EyeOff,
  Pencil,
  FolderOpen,
} from 'lucide-react'
import { livePort, type LiveProject, type LiveSession, type Snapshot } from '../client/live.js'
import { host } from '../client/projectBots.js'
import { programNames } from './AgentHistory.js'
import { ProjectIcon } from './Workspace.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import './project-catalog.css'
import './catalog.css'
import './live-catalog.css'

export const listProject = (s: LiveSession) =>
  s.Archived ? s.ProjectID : s.ListProjectID || s.ProjectID
export const inHistory = (s: LiveSession) => (s.Imported ? !s.Promoted : !!s.History)
export function threadStatus(s: LiveSession) {
  if (s.Namespace && !s.Archived && s.State === 'offline') return '可续聊'
  if ((s.Imported && !s.Namespace) || s.Archived) return '本地历史'
  if (s.Installation?.Agent && s.Installation.Agent !== 'codex') return ''
  if (s.NativeState === 'deleted') return '原会话已删除'
  if (s.NativeState === 'archived') return 'Codex 已归档'
  if (s.NativeState === 'missing' || s.NativeState === 'unavailable') return '暂不可用'
  if (s.State === 'offline') return '本地历史'
  return s.NativeState === 'available' ? '已连接' : ''
}
export const source = (s: LiveSession) =>
  programNames[s.Installation?.Agent || 'codex'] || s.Installation?.Agent || 'Codex'
type Props = {
  projects: LiveProject[]
  sessions: LiveSession[]
  pick: (project: string, session?: string) => void
  close: () => void
}
type Hit = { ID: string; Kind: string; Excerpt: string }

export function SearchCatalog({ projects, sessions, pick, close }: Props) {
  const [query, search] = useState('')
  const [hits, set] = useState<Hit[]>()
  const [error, fail] = useState(false)
  useEffect(() => {
    let active = true
    set(undefined)
    fail(false)
    const timer = window.setTimeout(() => {
      host<Hit[]>('SearchCatalog', query)
        .then((rows) => {
          if (active) set(rows)
        })
        .catch(() => {
          if (active) fail(true)
        })
    }, 120)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [query])
  const byId = new Map(sessions.map((s) => [s.ID, s]))
  const results = (hits ?? []).flatMap((hit) => {
    const s = byId.get(hit.ID)
    return s
      ? [{ s, hit, group: s.Archived ? '已归档' : inHistory(s) ? '历史会话' : '项目会话' }]
      : []
  })
  return (
    <Dialog title="搜索会话" close={close}>
      <label className="catalog-query">
        <Search size={17} />
        <input
          type="search"
          aria-label="跨项目搜索"
          autoFocus
          placeholder="搜索项目、单号、消息或交付记录"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="catalog-results">
        {['项目会话', '历史会话', '已归档'].map((group) => {
          const rows = results.filter((x) => x.group === group)
          if (!rows.length) return null
          return (
            <section key={group}>
              <h3>
                {group} · {rows.length}
              </h3>
              {rows.map(({ s, hit }) => {
                const p = projects.find((p) => p.ID === s.ProjectID)
                const filed = projects.find((p) => p.ID === listProject(s))
                const duplicate = rows.some(
                  (r) => r.s.ID !== s.ID && r.s.Title === s.Title && r.s.ProjectID === s.ProjectID,
                )
                return (
                  <button key={s.ID} data-record={s.ID} onClick={() => pick(s.ProjectID, s.ID)}>
                    <ProjectIcon id={p?.Icon || 'orbit'} />
                    <span>
                      <strong>{s.Title}</strong>
                      <small title={s.Directory}>
                        {p?.Name || s.Directory} · {source(s)}{' '}
                        {threadStatus(s) && ' · ' + threadStatus(s)} {s.TaskID ? '· Bot' : ''}
                        {filed && filed.ID !== s.ProjectID ? ' · 列表 ' + filed.Name : ''}
                        {duplicate ? ' · ' + s.ID.slice(0, 8) : ''}
                      </small>
                      {projects.some((x) => x.Name === p?.Name && x.ID !== p?.ID) && (
                        <small>{s.Directory}</small>
                      )}
                      {hit.Excerpt && (
                        <small className="excerpt">
                          {hit.Kind} · {hit.Excerpt}
                        </small>
                      )}
                    </span>
                    <ChevronRight size={15} />
                  </button>
                )
              })}
            </section>
          )
        })}
        {error ? (
          <p role="alert">无法读取本地会话</p>
        ) : !hits ? (
          <p>正在查找…</p>
        ) : (
          !results.length && <p>未找到相关会话</p>
        )}
      </div>
    </Dialog>
  )
}

const icons = {
  orbit: '行星',
  nova: '太阳',
  copy: '图层',
  pixel: '方块',
  slate: '六边形',
  folder: '文件夹',
}
function ProjectSymbols({ icon, choose }: { icon?: string; choose: (id: string) => void }) {
  return (
    <div className="project-symbols" role="group" aria-label="项目图标">
      {Object.entries(icons).map(([id, text]) => (
        <button
          key={id}
          type="button"
          aria-label={text}
          title={text}
          aria-pressed={icon === id}
          onClick={() => choose(id)}
        >
          <ProjectIcon id={id} />
        </button>
      ))}
    </div>
  )
}

export function NewProject({
  close,
  created,
}: {
  close: () => void
  created: (id: string, snapshot: Snapshot) => void
}) {
  const [name, rename] = useState('')
  const [icon, choose] = useState('orbit')
  const [path, setPath] = useState({ Directory: '', Token: '' })
  const [busy, lock] = useState(false)
  const [error, report] = useState('')
  async function select() {
    lock(true)
    report('')
    try {
      const result = await livePort.choose()
      if (result.Token) setPath(result)
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  async function create() {
    if (busy || !name.trim() || !path.Token) return
    lock(true)
    report('')
    try {
      const id = await livePort.createProject(path.Token, name.trim(), icon)
      created(id, await livePort.snapshot())
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  return (
    <Dialog title="新建项目" close={close} busy={busy}>
      <form
        className="catalog-form project-form"
        onSubmit={(e) => {
          e.preventDefault()
          void create()
        }}
      >
        <ProjectSymbols icon={icon} choose={choose} />
        <label>
          名称
          <input
            autoFocus
            required
            placeholder="输入项目名称"
            maxLength={100}
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
        </label>
        <label htmlFor="project-dir">项目路径（必填）</label>
        <div className="project-directory">
          <input
            id="project-dir"
            readOnly
            aria-required="true"
            title={path.Directory}
            placeholder="请选择本地目录"
            value={path.Directory}
          />
          <button type="button" disabled={busy} onClick={select}>
            <FolderOpen size={15} />
            选择目录
          </button>
        </div>
        <small>
          {path.Token ? '创建后将关联此本地目录。' : '请选择有效的本地项目目录后再创建。'}
        </small>
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" disabled={busy} onClick={close}>
            取消
          </button>
          <button className="primary" disabled={busy || !name.trim() || !path.Token}>
            创建
          </button>
        </footer>
      </form>
    </Dialog>
  )
}

export function ManageProjects({
  initial,
  projects,
  sessions,
  pick,
  close,
  folder,
  busy,
}: Props & { initial?: LiveProject; folder: () => void; busy: boolean }) {
  const [editing, edit] = useState<LiveProject | undefined>(initial)
  const finish = () => (initial ? close() : edit(undefined))
  const [error, report] = useState('')
  const [writing, lock] = useState(false)
  async function write(p: LiveProject) {
    lock(true)
    report('')
    try {
      await host('SetProjectDisplay', p.ID, p.Name, p.Icon || 'orbit', !!p.Hidden)
      finish()
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  if (editing)
    return (
      <Dialog title={initial ? '重新编辑工作区域' : '编辑项目'} close={finish} busy={writing}>
        <form
          className="catalog-form project-form"
          onSubmit={(e) => {
            e.preventDefault()
            void write(editing)
          }}
        >
          <ProjectSymbols icon={editing.Icon} choose={(Icon) => edit({ ...editing, Icon })} />
          <label>
            项目名称
            <input
              autoFocus
              value={editing.Name}
              maxLength={100}
              onChange={(e) => edit({ ...editing, Name: e.target.value })}
            />
          </label>
          <label>
            原始目录
            <input readOnly value={editing.Directory} />
          </label>
          {error && <p role="alert">{error}</p>}
          <button type="button" disabled={writing} onClick={finish}>
            取消
          </button>
          <button className="primary" disabled={writing || !editing.Name.trim()}>
            保存项目
          </button>
        </form>
      </Dialog>
    )
  return (
    <Dialog title="项目管理" close={close} busy={busy || writing}>
      <div className="live-list">
        <section className="managed-projects">
          {projects.map((p) => {
            const rows = sessions.filter((s) => listProject(s) === p.ID && !s.Archived)
            const history = rows.filter(inHistory).length
            const action = (p.Hidden ? '显示 ' : '隐藏 ') + p.Name
            return (
              <div key={p.ID}>
                <button
                  onClick={() => pick(p.ID)}
                  disabled={!p.Available || busy}
                  title={p.Directory}
                >
                  <ProjectIcon id={p.Icon || 'orbit'} />
                  <span>
                    <strong>
                      {p.Name}
                      {p.Hidden ? ' · 已隐藏' : ''}
                    </strong>
                    <small>{p.Directory}</small>
                  </span>
                  <span>
                    {rows.length - history} 个会话
                    <small>{p.Available ? '历史 ' + history : '仅历史'}</small>
                  </span>
                </button>
                <button
                  title="编辑项目"
                  aria-label={'编辑 ' + p.Name}
                  disabled={writing}
                  onClick={() => {
                    report('')
                    edit(p)
                  }}
                >
                  <Pencil size={15} />
                </button>
                <button
                  title={action}
                  aria-label={action}
                  disabled={writing}
                  onClick={() => write({ ...p, Hidden: !p.Hidden })}
                >
                  {p.Hidden ? <Eye size={16} /> : <EyeOff size={16} />}
                </button>
              </div>
            )
          })}
        </section>
      </div>
      <p className="catalog-hint">隐藏仅影响项目栏。当前项目和有待处理请求的项目仍会显示。</p>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy || writing} onClick={folder}>
        <FolderOpen size={16} />
        打开本地项目
      </button>
    </Dialog>
  )
}

type ArchiveRow = { LocalReason: string; ID: string; Block: string; Token: string }
export function SessionActions({
  sidebar = false,
  s,
  projects,
  busy,
}: {
  sidebar?: boolean
  s: LiveSession
  projects: LiveProject[]
  busy: boolean
}) {
  const [mode, set] = useState('')
  const [name, rename] = useState(s.Title)
  const [target, move] = useState(listProject(s))
  const [error, report] = useState('')
  const [writing, lock] = useState(false)
  const pending = busy || writing
  const options = [
    {
      icon: s.Pinned ? <PinOff size={15} /> : <Pin size={15} />,
      value: s.Pinned ? 'unpin' : 'pin',
      label: s.Pinned ? '取消置顶' : '置顶会话',
    },
    { icon: <Pencil size={15} />, value: 'rename', label: '重命名' },
    {
      icon: inHistory(s) ? <List size={15} /> : <History size={15} />,
      value: inHistory(s) ? 'list' : 'history',
      label: inHistory(s) ? '移到项目列表' : '移回历史会话',
    },
    { icon: <FolderInput size={15} />, value: 'move', label: '移至项目' },
    { icon: <Archive size={15} />, value: 'archive', label: '归档会话' },
  ]
  const close = () => {
    set('')
    report('')
  }
  async function apply(action: string) {
    lock(true)
    try {
      if (action === 'archive') {
        const row = (await host<ArchiveRow[]>('ArchivePreview')).find((r) => r.ID === s.ID)
        if (!row || row.Block) throw new Error(row?.Block || '无法核对会话')
        if ((row.LocalReason || '') !== (s.LocalArchiveReason || ''))
          throw new Error('归档范围已变化，请重新核对')
        const notes = await host<string[]>('Archive', [
          { ID: s.ID, Token: row.Token, Clean: false, LocalOnly: !!row.LocalReason },
        ])
        const updated = await host<{ Sessions: LiveSession[] }>('Snapshot')
        if (!updated.Sessions.some((row) => row.ID === s.ID && row.Archived))
          throw new Error(notes[0] || '归档未完成')
      } else
        await host(
          'OrganizeSession',
          s.ID,
          action,
          action === 'rename' ? name : action === 'move' ? target : '',
        )
      close()
    } catch (e) {
      report(String(e))
      set(action)
    } finally {
      lock(false)
    }
  }
  function choose(action: string) {
    rename(s.Title)
    move(listProject(s))
    report('')
    if (['rename', 'move', 'archive'].includes(action)) set(action)
    else void apply(action)
  }
  if (s.Archived) return <b>{s.Title}</b>
  return (
    <div className="live-session-menu">
      {!sidebar && s.NativeState === 'deleted' && (
        <button className="guide" disabled={pending} onClick={() => set('archive')}>
          整理本地副本
        </button>
      )}
      {sidebar ? (
        <ThreadTools
          pinned={!!s.Pinned}
          title={s.Title}
          options={options}
          busy={pending}
          choose={choose}
        />
      ) : (
        <Dropdown
          value=""
          triggerLabel={s.Title}
          placement="inline"
          label="会话菜单"
          heading="整理会话"
          busy={pending}
          options={options}
          select={choose}
        />
      )}
      {mode && (
        <Dialog
          title={options.find((o) => o.value === mode)?.label || '整理会话'}
          close={close}
          busy={pending}
        >
          <form
            className="catalog-form"
            onSubmit={(e) => {
              e.preventDefault()
              void apply(mode)
            }}
          >
            {mode === 'rename' && (
              <label>
                会话名称
                <input
                  autoFocus
                  maxLength={100}
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                />
              </label>
            )}
            {mode === 'move' && (
              <>
                <p>工作目录仍为 {s.Directory}。仅调整列表位置，保留原项目的执行权限和 Bot 绑定。</p>
                <Dropdown
                  label="展示项目"
                  heading="选择展示位置"
                  busy={pending}
                  value={target}
                  options={projects.map((p) => ({
                    value: p.ID,
                    label: p.Name,
                    description: p.Directory,
                  }))}
                  select={move}
                />
                <p>{projects.find((p) => p.ID === target)?.Directory}</p>
              </>
            )}
            {mode === 'archive' && (
              <p>
                {s.LocalArchiveReason
                  ? s.LocalArchiveReason + '，仅在 Argus 归档'
                  : '将在 Argus 和 Codex 中同时归档'}
                「{s.Title}」。保留历史、文件和工作树，可从「归档与回收」恢复。
              </p>
            )}
            {mode === 'archive' && <small>会话 ID · {s.ID.slice(0, 8)}</small>}
            {error && <p role="alert">{error}</p>}
            <footer className="session-actions">
              <button type="button" disabled={pending} onClick={close}>
                取消
              </button>
              <button
                className="primary"
                disabled={
                  pending ||
                  (mode === 'rename' && !name.trim()) ||
                  (mode === 'move' && (!target || target === listProject(s)))
                }
              >
                {mode === 'archive' && pending
                  ? '正在归档…'
                  : mode === 'archive' && error
                    ? '重试归档'
                    : mode === 'archive' && s.LocalArchiveReason
                      ? '仅归档本地副本'
                      : '确认'}
              </button>
            </footer>
          </form>
        </Dialog>
      )}
    </div>
  )
}
