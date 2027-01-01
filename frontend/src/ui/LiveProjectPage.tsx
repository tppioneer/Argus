import { useDirectory } from '../client/directory.js'
import { AvailabilityHint } from './AvailabilityHint.js'
import { useEffect, useState } from 'react'
import {
  ChevronRight,
  ChevronLeft,
  Clock3,
  Folder,
  Plus,
  Search,
  MessagesSquare,
  RefreshCw,
  Pause,
  Play,
  SlidersHorizontal,
  Ellipsis,
  FolderOpen,
  FolderMinus,
  Pencil,
  CircleCheck,
  LoaderCircle,
} from 'lucide-react'
import { ProjectIcon } from './Workspace.js'
import { Dropdown } from './Dropdown.js'
import { Dialog } from './Controls.js'
import { SessionActions, threadStatus } from './LiveCatalog.js'
import { AgentIcon } from './Agent.js'
import { host } from '../client/projectBots.js'
import { type LiveProject, type LiveSession } from '../client/live.js'
import {
  type SyncActions,
  projectEntries,
  names,
  ids,
  relative,
  unassignedCodexLabel,
} from '../client/subscriptions.js'

type Props = {
  projects: LiveProject[]
  project: LiveProject
  sync: SyncActions
  sessions: LiveSession[]
  pick: (id: string, sid?: string) => void
  busy: boolean
  rename: () => void
  remove: () => void
  queries: Map<string, string>
  positions: Map<string, number>
}
export function LiveProjectPage({
  projects,
  project: p,
  sync,
  sessions,
  pick,
  busy,
  rename,
  remove,
  queries,
  positions,
}: Props) {
  const [text, search] = useState(queries.get(p.ID) || ''),
    [page, go] = useState(positions.get(p.ID) || 0),
    [agent, filter] = useState('all')
  const config = sync.configs.find((x) => x.ID === p.ID),
    sources = config?.Sources || [],
    agents = ids(sources)
  const rows = projectEntries(p.ID, sessions, sync.rows)
  const {product} = useDirectory()
  const query = text.trim().toLowerCase()
  const [matches, setMatches] = useState(new Set<string>())
  const revision = rows.reduce((seq, row) => Math.max(seq, row.local?.Seq ?? 0), 0)
  // Debounce background updates separately. A streaming session should never
  // clear the current search results or keep a new search from running.
  const [settled, setSettled] = useState(revision)
  useEffect(() => {
    if (!query || settled === revision) return
    const timer = setTimeout(() => setSettled(revision), 500)
    return () => clearTimeout(timer)
  }, [revision, query, settled])
  useEffect(() => { setMatches(new Set()) }, [p.ID, query])
  useEffect(() => {
    if (!query) return
    let disposed = false
    const timer = setTimeout(() => {
      host<string[]>('SearchWorkspaceMessages', p.ID, query)
        .then((ids) => { if (!disposed) setMatches(new Set(ids)) })
        .catch(() => { if (!disposed) sync.warn('检索本地消息失败') })
    }, 150)
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [p.ID, query, settled])
  const visible = rows.filter(
    (x) =>
      (agent === 'all' || product(x.agent) === agent) &&
      (!query || [x.title, x.meta?.Label].join(' ').toLowerCase().includes(query) || matches.has(x.id)),
  )
  const last = Math.max(0, Math.ceil(visible.length / 7) - 1),
    n = Math.min(last, page)
  function turn(i: number) {
    go(i)
    positions.set(p.ID, i)
  }
  const opts = [
    {
      value: 'now',
      label: '立即同步',
      icon: <RefreshCw />,
      disabled: !agents.length || sync.syncing,
    },
    {
      value: 'pause',
      label: config?.Auto ? '暂停自动同步' : '恢复自动同步',
      icon: config?.Auto ? <Pause /> : <Play />,
      disabled: !agents.length,
    },
    { value: 'manage', label: '管理同步来源', icon: <SlidersHorizontal /> },
  ]
  function action(option: string) {
    switch (option) {
      case 'now':
        void sync.refresh(p.ID, true)
        break
      case 'pause':
        if (config) void sync.toggle(config)
        break
      case 'manage':
        sync.edit({ project: p.ID })
        break
      case 'rename':
        rename()
        break
      case 'folder':
        void host('RevealProject', p.ID).catch((e) => sync.warn(String(e)))
        break
      case 'remove':
        remove()
    }
  }
  const stamp = config?.Issues?.length
    ? '部分未更新'
    : !agents.length
      ? '设置同步'
      : config?.Auto
        ? '自动同步'
        : '已暂停'
  return (
    <section className="project-page sc-page">
      <header>
        <ProjectIcon id={p.Icon || 'orbit'} />
        <div className="sc-project-name">
          <h1>
            <span>{p.Name}</span>
            <Dropdown
              placement="floating"
              label="项目操作"
              heading={p.Name}
              triggerLabel={<Ellipsis />}
              value=""
              busy={busy}
              select={action}
              options={[
                ...opts,
                { value: 'rename', label: '项目管理', icon: <Pencil /> },
                { value: 'folder', label: '打开文件夹', icon: <FolderOpen /> },
                { value: 'remove', label: '移除项目', icon: <FolderMinus /> },
              ]}
            />
          </h1>
          <p title={p.Directory}>
            <Folder size={15} />
            <span>{p.Directory}</span>
          </p>
        </div>
        <div className="sc-badge">
          <Dropdown
            label="同步状态"
            heading={config ? '上次同步 · ' + relative(config.Updated) : '同步状态'}
            value=""
            busy={busy}
            triggerLabel={
              <span>
                <i className={config?.Issues?.length ? 'warn' : config?.Auto ? 'on' : ''} />
                {sync.syncing ? '同步中…' : stamp}
                {agents.length ? ' · ' + agents.length + ' 个来源' : ''}
              </span>
            }
            options={[
              ...agents.map((a) => ({
                value: a,
                label:
                  (names[a] || a) +
                  '　' +
                  sources.filter((s) => s.Agent === a).reduce((n, s) => s.Count + n, 0) +
                  ' 条',
                icon: <AgentIcon id={a} />,
                disabled: true,
              })),
              ...opts,
            ]}
            select={action}
          />
        </div>
        <button className="primary" disabled={busy || !p.Available} onClick={() => pick(p.ID)}>
          <Plus size={17} />
          新建会话
        </button>
      </header>
      {config?.Issues?.length ? <div className="sc-warn">{config.Issues.join('　')}</div> : null}
      <div className="sc-filters">
        <MessagesSquare />
        <b>会话</b>
        <span className="sc-count">{rows.length}</span>
        <label className="sc-right">
          <Search />
          <input
            placeholder="搜索会话"
            type="search"
            value={text}
            onChange={(e) => {
              search(e.target.value)
              queries.set(p.ID, e.target.value)
              turn(0)
            }}
          />
        </label>
        <Dropdown
          label="筛选会话来源"
          heading="Agent"
          value={agent}
          options={['all', ...new Set(rows.map((x) => product(x.agent)))].map((a) => ({
            value: a,
            label: names[a] || '全部 Agent',
          }))}
          busy={busy}
          select={(a) => {
            filter(a)
            turn(0)
          }}
        />
      </div>
      <div className="sc-table">
        <div className="columns sc-columns">
          <span>会话</span>
          <span>Agent</span>
          <span>状态</span>
          <span>最近活跃 ↓</span>
          <span>操作</span>
        </div>
        {visible.slice(n * 7, n * 7 + 7).map((x) => {
          const s = x.local,
            meta = x.meta,
            opening = !!sync.opening && sync.opening === (meta?.ID || s?.IndexID || x.id)
          const status = opening
            ? '正在读取…'
            : s?.Decisions?.some((d) => d.State === 'pending')
            ? '等待处理'
            : s?.Queue?.length || s?.State === 'waiting_model'
              ? '排队中'
              : s?.ExecutionID
                ? '执行中'
                : s?.State === 'failed'
                  ? '执行失败'
                  : (s && threadStatus(s)) ||
                    (s?.State === 'ready' ? '已连接' : x.date ? '最近活跃' : '—')
          return (
            <div
              className={'sc-columns sc-entry ' + (meta?.Fresh ? 'fresh' : '')}
              key={s?.IndexID || meta?.ID || x.id}
            >
              <button
                className={'session-row ' + (opening ? 'opening' : '')}
                disabled={busy || opening}
                aria-busy={opening || undefined}
                onClick={() => void sync.open(x)}
              >
                <span>
                  <strong>{x.title}</strong>
                  {meta?.Fresh && <em>新同步</em>}
                  <small>
                    {meta
                      ? meta.Kind === 'native'
                        ? meta.Label + ' · 原生项目'
                        : meta.Kind === 'directory'
                          ? p.Name + ' · 按目录归组'
                          : meta.Kind === 'unassigned'
                            ? unassignedCodexLabel
                            : meta.Label
                      : s?.Model || s?.Directory}
                  </small>
                </span>
                <span>
                  <AgentIcon id={x.agent} />
                  {names[x.agent]}
                </span>
                <span>
                  {opening ? (
                    <LoaderCircle className="sc-spin" />
                  ) : status === '最近活跃' ? (
                    <Clock3 />
                  ) : status === '已连接' ? (
                    <CircleCheck />
                  ) : null}
                  <AvailabilityHint
                    reason={status === '暂不可用' ? s?.NativeReason || s?.NativeState : undefined}
                  >
                    {status}
                  </AvailabilityHint>
                </span>
                <span>{relative(x.date)}</span>
              </button>
              <SessionActions
                compact
                sync={sync}
                s={s}
                index={meta}
                projects={projects}
                busy={busy}
              />
            </div>
          )
        })}
        {!visible.length && (
          <p className="sc-note">
            {rows.length ? '没有匹配的会话' : '此项目暂无会话'}{' '}
            <button className="sc-link" onClick={() => action('manage')}>
              管理同步来源
            </button>
          </p>
        )}
        <div className="sc-pages">
          <small>共 {visible.length} 条</small>
          <button
            className="sc-right"
            aria-label="上一页"
            disabled={!n}
            onClick={() => turn(n - 1)}
          >
            <ChevronLeft />
          </button>
          {n + 1} / {last + 1}
          <button aria-label="下一页" disabled={n >= last} onClick={() => turn(n + 1)}>
            <ChevronRight />
          </button>
        </div>
      </div>
    </section>
  )
}

export function RemoveProjectDialog({
  project: p,
  sync,
  busy,
  close,
  removed,
}: Pick<Props, 'project' | 'sync' | 'busy'> & { close: () => void; removed: () => void }) {
  const [removing, setRemoving] = useState(false)
  const [problem, describe] = useState('')
  return (
    <Dialog title={`从 Argus 移除「${p.Name}」？`} busy={removing} close={close}>
      <p style={{ overflowWrap: 'anywhere' }}>{p.Directory}</p>
      <p>
        移除后将停止同步。电脑上的文件、Git 仓库、工作树、已有聊天和 Agent
        原生会话都会保留。重新添加此目录即可找回会话。
      </p>
      <p>关联 Bot 和任务记录会保留。移除后，Bot 无法再向此项目派发任务。</p>
      {problem && <p role="alert">{problem}</p>}
      <div className="sc-foot">
        <button className="sc-right" disabled={removing} onClick={close}>
          取消
        </button>
        <button
          className="primary"
          disabled={removing || busy}
          onClick={async () => {
            setRemoving(true)
            try {
              await host('RemoveProject', p.ID)
              close()
              removed()
              void sync.reload().catch(() => sync.warn('项目已移除，请重新打开项目列表。'))
            } catch (e) {
              describe(String(e))
            } finally {
              setRemoving(false)
            }
          }}
        >
          {removing ? '正在移除…' : '移除项目'}
        </button>
      </div>
    </Dialog>
  )
}
