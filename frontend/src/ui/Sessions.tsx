import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  Folder,
  GitBranch,
  MessagesSquare,
  Plus,
  Search,
  FileSearch,
  ArrowDown,
  SquareTerminal,
} from 'lucide-react'
import type { Project, Session, SessionStatus } from '../contracts/argus.js'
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
function Status({ status }: { status: SessionStatus }) {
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
            <Status status={s.status} />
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
export function Thread({
  session,
  project,
  positions,
}: {
  session: Session
  project: Project
  positions: Positions
}) {
  const { pending, status } = session
  return (
    <>
      <header className="toolbar thread-title">
        <strong>{session.title}</strong>
        <GitBranch size={15} />
        {project.branch}
        <Status status={status} />
      </header>
      <Reader positions={positions} id={session.id}>
        <article>
          {session.messages.map((m) =>
            m.role === 'user' ? (
              <p className="user-message" key={m.id}>
                {m.text}
              </p>
            ) : m.role === 'agent' ? (
              <section key={m.id}>
                <h3>
                  <CodexIcon size={23} />
                  Codex <small>{session.modelId}</small>
                </h3>
                <p>{m.text || '正在分析…'}</p>
              </section>
            ) : (
              <p className="activity" key={m.id}>
                <FileSearch size={16} />
                {m.text}
              </p>
            ),
          )}
          {session.reports.map((r) => (
            <details key={r.id}>
              <summary>分析报告 v{r.version}</summary>
              {r.markdown}
            </details>
          ))}
          {session.outcomes.map((r) => (
            <details key={r.turnId}>
              <summary>
                修改结果 · {statusText[r.status]} · {r.changes.length} 个文件
              </summary>
              {r.changes.map((c) => c.path).join('\n')}
              <p>{r.verification.output}</p>
            </details>
          ))}
          {pending && (
            <section className="question">
              <strong>
                {pending.kind === 'question'
                  ? pending.prompt
                  : pending.kind === 'command'
                    ? '命令许可'
                    : '方案审批 · v' + pending.reportVersion}
              </strong>
              {pending.kind === 'question' &&
                pending.options.map((o) => (
                  <p key={o.id}>
                    {o.label}
                    {o.id === pending.recommendedId && <small>推荐</small>}
                  </p>
                ))}
              {pending.kind === 'command' && (
                <p>
                  <SquareTerminal size={15} /> {pending.command} · {pending.purpose}
                </p>
              )}
              <footer>待处理 · 当前版本仅供查看</footer>
            </section>
          )}
        </article>
      </Reader>
    </>
  )
}
