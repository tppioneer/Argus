import { agentName, activeRows } from '../client/agents.js'
import { AgentIcon } from './Agent.js'
import { ArchivePreview, SessionPin } from './Library.js'
import { Dropdown } from './Dropdown.js'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Folder, GitBranch, MessagesSquare, Plus, Search, ArrowDown } from 'lucide-react'
import type { Project, SessionStatus } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'
import { ProjectIcon } from './Workspace.js'

const statusText: Record<SessionStatus, string> = {
  idle: '空闲',
  running: '运行中',
  waiting: '待处理',
  stopped: '已停止',
  failed: '失败',
  completed: '已完成',
}
export function Status({ status }: { status: SessionStatus }) {
  return (
    <span className={'status ' + status}>
      <i />
      {statusText[status]}
    </span>
  )
}

type Positions = Map<string, number>
function Reader({
  id,
  positions,
  children,
}: {
  id: string
  positions: Positions
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.scrollTop = positions.get(id) ?? 0
    return () => {
      positions.set(id, el.scrollTop)
    }
  }, [id, positions])
  return (
    <div ref={ref} className="reader">
      {children}
    </div>
  )
}

export function ProjectPage({
  project,
  nav,
  positions,
  queries,
  offline,
}: {
  project: Project
  nav: Navigation
  positions: Positions
  queries: Map<string, string>
  offline: boolean
}) {
  const { sessions, disabled, newDraft, locate } = nav
  const past = nav.historyProject === project.id
  const current = activeRows(sessions)
  return (
    <ProjectTable
      project={project}
      disabled={disabled}
      offline={offline}
      positions={positions}
      queries={queries}
      past={past}
      showPast={(v) => nav.showHistory(v ? project.id : '')}
      rename={() => nav.show('rename')}
      newDraft={() => newDraft()}
      index={!!nav.state.openCode?.indexHistory}
      agents={
        nav.state.openCode
          ? [
              { value: 'codex', label: 'Codex' },
              { value: 'opencode', label: 'OpenCode' },
            ]
          : []
      }
      move={(ids, done) => nav.organize(ids, 'moveIn', done)}
      preview={(id, close) => {
        const s = sessions.find((x) => x.id === id && x.history)
        return s && <ArchivePreview session={s} nav={nav} close={close} />
      }}
      sessions={[...current, ...sessions.filter((s) => s.history)].map((s) => ({
        id: s.id,
        title: s.title,
        history: s.history,
        agentId: s.agentId,
        agent: agentName(s.agentId),
        model: s.assignment ? '待分配' : s.modelId,
        body: s.messages.map((m) => m.text),
        open: () => locate(s),
        prefix: s.listProjectId
          ? '工作项目 ' + nav.state.projects.find((p) => p.id === s.projectId)?.name + ' · '
          : '',
        status: s.planPausedUntil ? (
          <span className="status waiting">额度暂停</span>
        ) : s.assignment ? (
          <span className="status waiting">待分配</span>
        ) : (
          <Status status={s.status} />
        ),
        actions: (
          <>
            <SessionPin session={s} nav={nav} />
            {s.sourceKey && (
              <button
                className="move-history"
                disabled={!!s.pending || s.status === 'running' || disabled}
                onClick={() => nav.organize([s.id], 'history', () => {})}
              >
                移回历史
              </button>
            )}
          </>
        ),
      }))}
    />
  )
}

export function ProjectTable({
  sync,
  project,
  disabled,
  offline,
  positions,
  queries,
  past,
  showPast,
  rename,
  newDraft,
  index,
  agents,
  move,
  preview: drawer,
  sessions,
}: {
  sync?: ReactNode
  project: { id: string; name: string; icon?: string; path: string; branch?: string }
  disabled: boolean
  offline: boolean
  positions: Positions
  queries: Map<string, string>
  past: boolean
  showPast: (value: boolean) => void
  rename: () => void
  newDraft: () => void
  index: boolean
  agents: { value: string; label: string }[]
  move: (ids: string[], done: () => void) => void
  preview: (id: string, close: () => void) => ReactNode
  sessions: {
    id: string
    title: string
    history?: boolean
    agentId: string
    agent: string
    model: string
    body: string[]
    open: () => void
    prefix: string
    status: ReactNode
    actions: ReactNode
  }[]
}) {
  const [query, search] = useState(() => queries.get(project.id) ?? '')
  const [filter, select] = useState('all')
  const [selected, check] = useState<string[]>([])
  const [preview, peek] = useState('')
  const history = sessions.filter((s) => s.history)
  const current = sessions.filter((s) => !s.history)
  const term = query.trim().toLowerCase()
  const rows = (past ? history : current)
    .filter((s) => filter === 'all' || s.agentId === filter)
    .filter(
      (s) =>
        s.title.toLowerCase().includes(term) || s.body.some((m) => m.toLowerCase().includes(term)),
    )
  return (
    <section className="project-page">
      <header>
        <ProjectIcon id={project.icon ?? project.id} />
        <div>
          <h1>
            {project.name}
            <button
              title="修改显示名"
              aria-label="修改项目显示名"
              className="edit-project"
              onClick={() => rename()}
            >
              ···
            </button>
          </h1>
          <p>
            <Folder size={15} />
            {project.path}
            <GitBranch size={15} />
            {project.branch}
          </p>
        </div>
        {sync}
        <button className="primary" disabled={disabled || offline} onClick={() => newDraft()}>
          <Plus size={17} />
          新建会话
        </button>
      </header>
      <div className="filters">
        <div className="category">
          <button
            aria-pressed={!past}
            onClick={() => {
              showPast(false)
              check([])
            }}
          >
            <MessagesSquare size={16} />
            项目会话<b>{current.length}</b>
          </button>
          {(history.length > 0 || index) && (
            <button aria-pressed={past} onClick={() => showPast(true)}>
              历史会话<b>{history.length}</b>
            </button>
          )}
        </div>
        {selected.length > 0 && (
          <button
            className="move-history"
            disabled={disabled}
            onClick={() =>
              move(selected, () => {
                showPast(false)
                check([])
              })
            }
          >
            移入项目 ({selected.length})
          </button>
        )}
        <label>
          <Search size={16} />
          <input
            type="search"
            placeholder="搜索会话"
            aria-label="搜索会话"
            value={query}
            onChange={(e) => {
              queries.set(project.id, e.target.value)
              check([])
              search(e.target.value)
            }}
          />
        </label>
        {agents.length > 0 && (
          <Dropdown
            label="筛选 Agent"
            heading="按来源筛选"
            busy={disabled}
            options={[{ value: 'all', label: '全部 Agent' }, ...agents]}
            value={filter}
            select={(id) => {
              select(id)
              check([])
            }}
          />
        )}
      </div>
      {preview &&
        drawer(preview, () => {
          peek('')
          check([])
        })}
      <Reader positions={positions} id={project.id + (past ? '-history' : '-active')}>
        <div className="columns" data-past={past}>
          <span>会话</span>
          <span>Agent</span>
          <span>
            最近对话 <ArrowDown size={14} />
          </span>
          {!past && <span>操作</span>}
        </div>
        {rows.map((s) => (
          <div className="session-line" data-past={past} key={s.id}>
            {past && (
              <input
                type="checkbox"
                aria-label={'选择 ' + s.agent + ' ' + s.title}
                checked={selected.includes(s.id)}
                onChange={(e) =>
                  check((old) =>
                    e.target.checked ? [...old, s.id] : old.filter((id) => id !== s.id),
                  )
                }
              />
            )}
            <button
              className="session-row"
              disabled={disabled}
              onClick={() => (past ? peek(s.id) : s.open())}
            >
              <span>
                <strong>{s.title}</strong>
                <small>
                  {s.prefix}
                  {s.body.at(-1) || '等待首次发送'}{' '}
                </small>
              </span>
              <span>
                <AgentIcon id={s.agentId} size={18} /> {s.agent}
                <small>{s.model}</small>
              </span>
              {s.status}
            </button>
            {!past && <div className="session-controls">{s.actions}</div>}
          </div>
        ))}
        {!rows.length && !offline && (
          <div className="empty">
            <MessagesSquare size={28} />
            {sessions.length ? '未找到匹配的会话' : '还没有项目会话'}
            {sessions.length ? (
              <button
                className="link"
                onClick={() => {
                  queries.delete(project.id)
                  select('all')
                  check([])
                  search('')
                }}
              >
                清除搜索
              </button>
            ) : (
              <button className="link" disabled={disabled} onClick={() => newDraft()}>
                新建会话
              </button>
            )}
          </div>
        )}
      </Reader>
    </section>
  )
}
