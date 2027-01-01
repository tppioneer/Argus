import { HelperSettings, useHelperConfig } from './ProjectAssistant.js'
import { RailSearch, type RailHit } from './RailSearch.js'
import { type SyncActions, type IndexRow, names, projectEntries } from '../client/subscriptions.js'
import { archiveOne, useArchiving } from './ArchiveFeedback.js'
import { ThreadTools } from './WorkbenchRail.js'
import { useEffect, useState } from 'react'
import {
  Pin,
  PinOff,
  Archive,
  FolderInput,
  Eye,
  EyeOff,
  Ellipsis,
  Pencil,
  FolderOpen,
} from 'lucide-react'
import { livePort, type LiveProject, type LiveSession, type Snapshot } from '../client/live.js'
import { host } from '../client/projectBots.js'
import { useDirectory } from '../client/directory.js'
import { ProjectIcon } from './Workspace.js'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import './project-catalog.css'
import './catalog.css'
import './live-catalog.css'

export const listProject = (s: Pick<LiveSession, 'Archived' | 'ProjectID' | 'ListProjectID'>) =>
  s.Archived ? s.ProjectID : s.ListProjectID || s.ProjectID
export function threadStatus(s: LiveSession) {
  if (s.Imported && !s.Namespace) return '只读副本'
  if (s.Archived) return ''
  if (s.Installation?.Agent && s.Installation.Agent !== 'codex') return ''
  if (s.NativeState === 'deleted') return '原会话已删除'
  if (s.NativeState === 'archived') return 'Codex 已归档'
  if (s.NativeState === 'missing' || s.NativeState === 'unavailable') return '暂不可用'
  if (s.State === 'offline') return ''
  return s.NativeState === 'available' ? '已连接' : ''
}
export const source = (s: LiveSession, programNames: Record<string, string>) =>
  programNames[s.Installation?.Agent || 'codex'] || s.Installation?.Agent || 'Codex'
type Props = {
  sync: SyncActions
  projects: LiveProject[]
  sessions: LiveSession[]
  pick: (project: string, session?: string) => void
  close: () => void
}
type Hit = { ID: string; Kind: string; Excerpt: string }

export function SearchCatalog({
  sync,
  projects,
  sessions,
  pick,
  close,
  overview,
}: Props & { overview: (id: string) => void }) {
  const { labels: programNames } = useDirectory()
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
  const metadata = sync.rows
    .filter(
      (r) =>
        !r.Session &&
        [r.Title, r.Label, names[r.Agent], projects.find((p) => p.ID === r.Project)?.Name]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => b.Updated - a.Updated)
    .slice(0, 100)
  const byId = new Map(sessions.map((s) => [s.ID, s]))
  const term = query.trim().toLowerCase()
  const matches: RailHit[] = []
  const titles = new Map<string, number>()
  for (const session of sessions) {
    const key = JSON.stringify([session.ProjectID, session.Title])
    titles.set(key, (titles.get(key) ?? 0) + 1)
  }
  for (const hit of hits ?? []) {
    const s = byId.get(hit.ID)
    if (!s) continue
    const p = projects.find((p) => p.ID === s.ProjectID)
    const filed = projects.find((p) => p.ID === listProject(s))
    const duplicate = (titles.get(JSON.stringify([s.ProjectID, s.Title])) || 0) > 1
    matches.push({
      id: s.ID,
      title: s.Title,
      agent: s.Installation?.Agent || 'codex',
      date: s.Activity,
      path: s.Directory,
      group: s.Archived ? '已归档' : hit.Kind === '消息' ? '消息' : '会话',
      subtitle: [
        p?.Name || '未关联项目',
        source(s, programNames),
        threadStatus(s),
        s.TaskID && 'Bot',
        filed && filed.ID !== s.ProjectID && '列表 ' + filed.Name,
        duplicate && s.ID.slice(0, 8),
        projects.some((q) => q.Name === p?.Name && q.ID !== p?.ID) && s.Directory,
      ]
        .filter(Boolean)
        .join(' · '),
      excerpt:
        hit.Excerpt && !s.Title.toLowerCase().includes(term)
          ? hit.Kind + ' · ' + hit.Excerpt
          : undefined,
      open: () => pick(s.ProjectID, s.ID),
    })
  }
  for (const r of metadata)
    matches.push({
      id: r.ID,
      agent: r.Agent,
      title: r.Title,
      group: '同步会话',
      date: r.Updated,
      subtitle: [projects.find((p) => p.ID === r.Project)?.Name, names[r.Agent], r.Label]
        .filter(Boolean)
        .join(' · '),
      open: () =>
        void sync.open({ id: r.ID, title: r.Title, date: r.Updated, agent: r.Agent, meta: r }),
    })
  const groups = ['会话', '同步会话', '消息', '已归档']
  const results = term
    ? matches.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group))
    : matches
        .filter((m) => m.group !== '已归档')
        .sort((a, b) => (b.date || 0) - (a.date || 0))
        .slice(0, 3)
        .map((m) => ({ ...m, group: '最近会话' }))
  for (const p of projects)
    if (!p.Hidden && [p.Name, p.Directory].some((t) => t.toLowerCase().includes(term)))
      results.push({
        id: 'project/' + p.ID,
        group: '项目',
        title: p.Name,
        subtitle: p.Directory,
        icon: p.Icon,
        open: () => overview(p.ID),
      })
  return (
    <RailSearch
      {...{ query, search, close, results }}
      disabled={!!sync.opening}
      notice={error ? '无法读取本地会话' : !hits ? '正在查找…' : sync.message}
    />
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

export function NewProject(props: {
  close: () => void
  created: (id: string, snapshot: Snapshot) => void
}) {
  return <ProjectForm {...props} />
}

export function ProjectForm({
  project,
  close,
  created,
}: {
  close: () => void
  project?: LiveProject
  created: (id: string, snapshot: Snapshot) => void
}) {
  const helper = useHelperConfig(project?.ID)
  const [name, rename] = useState(project?.Name ?? '')
  const [icon, choose] = useState(project?.Icon || 'orbit')
  const [path, setPath] = useState({ Directory: project?.Directory || '', Token: '' })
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
    if (busy || !name.trim() || !path.Directory) return
    lock(true)
    report('')
    try {
      const id = project
        ? await host<string>(
            'SaveProjectWithAssistant',
            project.ID,
            path.Token,
            name.trim(),
            icon,
            helper.config,
          )
        : await livePort.createProject(path.Token, name.trim(), icon)
      created(id, await livePort.snapshot())
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  return (
    <Dialog title={project ? '项目设置' : '新建项目'} close={close} busy={busy}>
      <form
        className="catalog-form project-form"
        onSubmit={(e) => {
          e.preventDefault()
          void create()
        }}
      >
        <ProjectSymbols icon={icon} choose={choose} />
        <label>
          项目名称
          <input
            autoFocus
            required
            placeholder="输入项目名称"
            maxLength={100}
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
        </label>
        <label>本地目录</label>
        <div className="project-directory">
          <FolderOpen size={16} />
          <span title={path.Directory}>
            {path.Directory.split(/[\\/]/).filter(Boolean).pop() || '未选择文件夹'}
          </span>
          <button type="button" disabled={busy} onClick={select}>
            {path.Directory ? '更换文件夹' : '选择文件夹'}
          </button>
        </div>
        {project && path.Directory !== project.Directory && (
          <small>新会话使用所选文件夹。已有会话、独立工作树和 Bot 仍保留在原项目中。</small>
        )}
        {project && <HelperSettings {...helper} />}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" disabled={busy} onClick={close}>
            取消
          </button>
          <button
            className="primary"
            disabled={
              busy ||
              !name.trim() ||
              !path.Directory ||
              (!!project &&
                (!helper.config ||
                  (helper.config.Enabled &&
                    (!helper.config.Model || helper.config.ContextVersion !== 1))))
            }
          >
            {project ? '保存' : '创建'}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}

export function ManageProjects({
  sync,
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
      <ProjectForm
        project={editing}
        close={finish}
        created={(id) => {
          finish()
          if (id !== editing.ID) {
            close()
            pick(id)
          }
        }}
      />
    )
  return (
    <Dialog title="项目管理" close={close} busy={busy || writing}>
      <div className="live-list">
        <section className="managed-projects">
          {projects.map((p) => {
            const rows = projectEntries(p.ID, sessions, sync.rows)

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
                    {rows.length} 个会话
                    {!p.Available && <small>仅可查阅</small>}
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

type RenamePreview = { Agent: string; Reason: string; Token: string }

export function SessionActions({
  sidebar = false,
  s: bound,
  index,
  compact = false,
  sync,
  projects,
  busy,
}: {
  sidebar?: boolean
  compact?: boolean
  sync: SyncActions
  index?: IndexRow
  s?: LiveSession
  projects: LiveProject[]
  busy: boolean
}) {
  const s = bound ?? {
    ID: index!.ID,
    Title: index!.Title,
    ProjectID: index!.Project,
    ListProjectID: index!.ListProjectID,
    Pinned: index!.Pinned,
    Archived: false,
    Directory: projects.find((p) => p.ID === index!.Project)?.Directory,
    LocalArchiveReason: '尚未加载正文',
    NativeState: undefined,
  }
  const [mode, set] = useState('')
  const [name, rename] = useState(s.Title)
  const [scope, setScope] = useState<RenamePreview>()
  const [mirror, setMirror] = useState(false)
  const indexed = !bound
  const source =
    names[scope?.Agent || bound?.Installation?.Agent || index?.Agent || ''] || '原 Agent'
  useEffect(() => {
    if (mode !== 'rename') return
    let active = true
    setMirror(false)
    setScope(undefined)
    void host<RenamePreview>('PreviewRename', s.ID, indexed)
      .then((preview) => {
        if (active) setScope(preview)
      })
      .catch(() => {
        if (active) setScope({ Agent: '', Token: '', Reason: '暂时无法核对原会话' })
      })
    return () => {
      active = false
    }
  }, [mode, s.ID, indexed])
  const [target, move] = useState(listProject(s))
  const [error, report] = useState('')
  const [writing, lock] = useState(false)
  const [reviewSeq, review] = useState<number>()
  const archiving = useArchiving(s.ID)
  const block =
    mode === 'archive' && bound
      ? reviewSeq !== bound.Seq
        ? '本地记录已变化，请关闭后重新核对'
        : bound.ArchiveBlock
      : ''
  const pending = busy || writing || archiving
  const options = [
    {
      icon: s.Pinned ? <PinOff size={15} /> : <Pin size={15} />,
      value: s.Pinned ? 'unpin' : 'pin',
      label: s.Pinned ? '取消置顶' : '置顶会话',
    },
    { icon: <Pencil size={15} />, value: 'rename', label: '重命名' },
    { icon: <FolderInput size={15} />, value: 'move', label: '移至项目' },
    { icon: <Archive size={15} />, value: 'archive', label: '归档会话' },
    ...(!bound || bound.Imported
      ? [{ icon: <EyeOff size={15} />, value: 'remove', label: '从 Argus 移除' }]
      : []),
  ]
  const close = () => {
    set('')
    report('')
  }
  async function apply(action: string, localOnly = false) {
    if (pending || block) return
    if (action === 'archive' && bound) {
      close()
      void archiveOne(bound, localOnly)
      return
    }
    lock(true)
    try {
      if (action === 'rename' && mirror) {
        if (!scope?.Token) return
        await sync.renameBoth(s.ID, indexed, name, scope.Token, source)
        close()
        return
      }
      await sync.organize(
        s.ID,
        action,
        action === 'rename' ? name : action === 'move' ? target : '',
        !bound,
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
    if (action === 'archive') review(bound?.Seq)
    rename(s.Title)
    move(listProject(s))
    report('')
    if (['rename', 'move', 'archive', 'remove'].includes(action)) set(action)
    else void apply(action)
  }
  if (s.Archived) return <b>{s.Title}</b>
  return (
    <div className="live-session-menu">
      {!sidebar && !compact && s.NativeState === 'deleted' && (
        <button className="guide" disabled={pending} onClick={() => choose('archive')}>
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
          triggerLabel={compact ? <Ellipsis size={16} /> : s.Title}
          placement={compact ? 'floating' : 'inline'}
          label={compact ? '整理会话 · ' + s.Title : '会话菜单'}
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
              <>
                <label>
                  会话名称
                  <input
                    autoFocus
                    maxLength={100}
                    value={name}
                    disabled={pending}
                    onChange={(e) => rename(e.target.value)}
                  />
                </label>
                <div className="rename-scope">
                  <label>
                    <input
                      type="checkbox"
                      checked={mirror}
                      disabled={pending || !scope?.Token}
                      onChange={(e) => setMirror(e.target.checked)}
                    />
                    同步到原 Agent · {source}
                  </label>
                  <small role="status">
                    {!scope
                      ? '正在核对同步范围…'
                      : scope.Reason
                        ? scope.Reason + '，仅在 Argus 重命名。'
                        : mirror
                          ? '同时修改原会话标题。同步失败时仍保留本地名称。'
                          : '仅在 Argus 重命名，原端标题保持不变。'}
                  </small>
                </div>
              </>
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
            {mode === 'remove' && <RemoveNotice title={s.Title} />}
            {mode === 'archive' && (
              <p>
                {s.LocalArchiveReason
                  ? s.LocalArchiveReason + '，仅在 Argus 归档'
                  : '将在 Argus 和 Codex 中同时归档'}
                「{s.Title}」。保留历史、文件和工作树，可从「归档与回收」恢复。
              </p>
            )}
            {mode === 'archive' && <small>会话 ID · {s.ID.slice(0, 8)}</small>}
            {mode === 'archive' && bound?.LocalOption && !block && (
              <p>{bound.ArchiveFailure || '原会话暂不可用。'} 也可只整理本地列表，不更改原端。</p>
            )}
            {block && <p role="alert">{block}</p>}
            {error && <p role="alert">{error}</p>}
            <footer className="session-actions">
              <button type="button" disabled={pending} onClick={close}>
                取消
              </button>
              {mode === 'archive' && bound?.LocalOption && (
                <button
                  type="button"
                  disabled={pending || !!block}
                  onClick={() => void apply(mode, true)}
                >
                  仅在 Argus 归档
                </button>
              )}
              <button
                className="primary"
                disabled={
                  pending ||
                  !!block ||
                  (mode === 'rename' && (!name.trim() || (mirror && !scope?.Token))) ||
                  (mode === 'move' && (!target || target === listProject(s)))
                }
              >
                {mode === 'rename'
                  ? pending
                    ? mirror
                      ? '正在同步…'
                      : '正在保存…'
                    : mirror
                      ? '保存并同步'
                      : '确认'
                  : mode === 'remove'
                    ? '确认移除'
                    : mode === 'archive' && pending
                      ? '正在归档…'
                      : mode === 'archive' && error
                        ? '重试归档'
                        : mode === 'archive' && s.LocalArchiveReason
                          ? '仅在 Argus 归档'
                          : mode === 'archive' && bound?.LocalOption
                            ? bound.ArchiveFailure
                              ? '重试同步'
                              : '同步归档'
                            : '确认'}
              </button>
            </footer>
          </form>
        </Dialog>
      )}
    </div>
  )
}

export function RemoveNotice({ title }: { title: string }) {
  return (
    <p>
      从 Argus 移除「{title}」后，再次同步也不会显示。保留本地记录，不会删除原端会话、文件或工作树。
    </p>
  )
}
