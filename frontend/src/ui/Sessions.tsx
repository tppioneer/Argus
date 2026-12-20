import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Folder, GitBranch, MessagesSquare, Plus, Search, ArrowDown } from 'lucide-react'
import type { Project, SessionStatus } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'
import { CodexIcon, ProjectIcon } from './Workspace.js'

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
  const [query, search] = useState(() => queries.get(project.id) ?? '')
  const term = query.trim().toLowerCase()
  const rows = sessions.filter(
    (s) =>
      s.title.toLowerCase().includes(term) ||
      s.messages.some((m) => m.text.toLowerCase().includes(term)),
  )
  return (
    <section className="project-page">
      <header>
        <ProjectIcon id={project.id} />
        <div>
          <h1>{project.name}</h1>
          <p>
            <Folder size={15} />
            {project.path}
            <GitBranch size={15} />
            {project.branch}
          </p>
        </div>
        <button className="primary" disabled={disabled} onClick={() => newDraft()}>
          <Plus size={17} />
          新建会话
        </button>
      </header>
      <div className="filters">
        <div>
          <MessagesSquare size={16} />
          项目会话<b>{sessions.length}</b>
        </div>
        <label>
          <Search size={16} />
          <input
            type="search"
            placeholder="搜索会话"
            aria-label="搜索会话"
            value={query}
            onChange={(e) => {
              queries.set(project.id, e.target.value)
              search(e.target.value)
            }}
          />
        </label>
      </div>
      <div className="columns">
        <span>会话</span>
        <span>Agent</span>
        <span>
          最近对话 <ArrowDown size={14} />
        </span>
      </div>
      <Reader positions={positions} id={project.id}>
        {rows.map((s) => (
          <button className="session-row" key={s.id} disabled={disabled} onClick={() => locate(s)}>
            <span>
              <strong>{s.title}</strong>
              <small>{s.messages.at(-1)?.text || '等待首次发送'}</small>
            </span>
            <span>
              <CodexIcon size={18} />
              Codex<small>{s.modelId}</small>
            </span>
            {s.assignment ? (
              <span className="status waiting">待分配</span>
            ) : (
              <Status status={s.status} />
            )}
          </button>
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
