import { useLayoutEffect, useRef, useState } from 'react'
import { Archive, Eye, FileCode2, GitBranch, Search } from 'lucide-react'
import { agentName } from '../client/agents.js'
import { repairs } from '../client/results.js'
import { archiveReason } from '../client/space.js'
import type { Project, Session, SourceReference } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'
import { AgentIcon } from './Agent.js'
import { Dialog } from './Controls.js'
import { HandoffCard } from './Handoff.js'
import { Inspector, MessageInspector, type InspectorView } from './Inspector.js'
import { Receipt } from './Question.js'
import { Markdown } from './Report.js'
import { ResultSummary } from './Results.js'
import './archive-reader.css'

function branch(s: Session, p: Project) {
  return s.archivedBranch ?? s.workspace?.branch ?? (s.reclaimed ? '原分支未记录' : p.branch)
}

function ArchiveRecord({ session: s, project }: { session: Session; project: Project }) {
  const history = repairs(s, project)
  const [panel, open] = useState<InspectorView | SourceReference>()
  const view = panel && 'turnId' in panel ? panel : undefined
  const source = panel && !('turnId' in panel) ? panel : undefined
  const result = history.find((item) => item.turnId === view?.turnId)
  const reader = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const el = reader.current!
    el.scrollTop = el.scrollHeight
  }, [])
  function inspect(next: InspectorView | SourceReference) {
    anchor.current = document.activeElement as HTMLElement
    open(next)
  }
  function close() {
    open(undefined)
    requestAnimationFrame(() => anchor.current?.focus({ preventScroll: true }))
  }
  return (
    <section className="archive-record" aria-label="归档只读记录">
      <div className="archive-heading">
        <strong>{s.title}</strong>
        <small>
          <Eye size={14} />
          只读
        </small>
        <span>
          {project.name} · {s.id} <GitBranch size={14} />
          {branch(s, project)}
        </span>
      </div>
      <div className="thread-split">
        <div className="conversation">
          <div className="reader" ref={reader} tabIndex={0}>
            <article>
              {s.messages.map((m) => {
                if (m.transfer) return <HandoffCard key={m.id} info={m.transfer} session={s} />
                if (m.answer || m.decision) return <Receipt key={m.id} message={m} />
                if (m.role === 'user')
                  return (
                    <p key={m.id} className="user-message">
                      {m.text}
                    </p>
                  )
                if (m.role === 'agent')
                  return (
                    <section className="reply" key={m.id}>
                      <h3>
                        <AgentIcon id={s.agentId} size={21} />
                        {agentName(s.agentId)}
                        <small>{s.modelId}</small>
                      </h3>
                      <p>{m.text}</p>
                      {m.sources?.length ? (
                        <div className="message-files">
                          {m.sources.map((file, i) => (
                            <button key={i} onClick={() => inspect(file)}>
                              <FileCode2 size={14} />
                              {file.path}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </section>
                  )
                return (
                  <p className="activity" key={m.id}>
                    {m.role === 'tool' && '工具调用 · '}
                    {m.text}
                  </p>
                )
              })}
              {s.reports.map((report) => (
                <details className="archive-report" key={report.id}>
                  <summary>
                    分析报告 v{report.version} · {report.baseRevision}
                  </summary>
                  <Markdown report={report} />
                </details>
              ))}
              <ResultSummary history={history} open={inspect} active={view?.turnId} />
            </article>
          </div>
        </div>
        {result && view && (
          <Inspector
            readOnlyLabel="归档变更"
            result={result}
            view={view}
            onChange={open}
            close={close}
          />
        )}
        {source && <MessageInspector file={source} close={close} />}
      </div>
    </section>
  )
}

export function ArchiveReader({
  nav,
  project,
  back,
}: {
  nav: Navigation
  project: Project
  back: () => void
}) {
  const [query, search] = useState('')
  const [active, read] = useState('')
  const [ids, pick] = useState<string[]>([])
  const [message, note] = useState('')
  const term = query.trim().toLowerCase()
  const items = nav.state.sessions.filter(
    (s) =>
      s.projectId === project.id &&
      s.archived &&
      !s.history &&
      [s.title, s.id, branch(s, project), agentName(s.agentId)].some((v) =>
        v.toLowerCase().includes(term),
      ),
  )
  const current = items.find((s) => s.id === active) ?? items[0]
  const available = items.filter((s) => !archiveReason(s))
  const checked = available.filter((s) => ids.includes(s.id))
  const targets = checked.length ? checked : current && !archiveReason(current) ? [current] : []
  const newCount = targets.filter((s) => s.reclaimed).length
  function select(next: string[]) {
    note('')
    pick(next)
  }
  function restore() {
    nav.manageSpace(
      project.id,
      targets.map((s) => s.id),
      { action: 'restore' },
      (text) => {
        pick([])
        search('')
        note(text + ' · 已回到项目列表')
      },
    )
  }
  return (
    <Dialog title="已归档会话" close={nav.close} busy={nav.busy}>
      <div className="archive-library">
        <div className="archive-column">
          <strong>
            <Archive size={16} />
            {project.name}
            <small>{items.length}</small>
          </strong>
          <label className="archive-query">
            <Search size={15} />
            <input
              type="search"
              aria-label="搜索归档会话"
              placeholder="搜索会话、分支或 Agent"
              value={query}
              onChange={(e) => {
                search(e.target.value)
                select([])
              }}
            />
          </label>
          {!!available.length && (
            <label className="select-all">
              <input
                type="checkbox"
                checked={checked.length === available.length}
                disabled={nav.disabled}
                onChange={(e) => select(e.target.checked ? available.map((s) => s.id) : [])}
              />
              全选可用会话
            </label>
          )}
          <div className="archive-rows">
            {items.map((s) => (
              <div key={s.id} className={current?.id === s.id ? 'selected' : ''}>
                <input
                  type="checkbox"
                  aria-label={'选择 ' + agentName(s.agentId) + ' · ' + s.id}
                  checked={checked.includes(s)}
                  disabled={!!archiveReason(s) || nav.disabled}
                  onChange={(e) =>
                    select(e.target.checked ? [...ids, s.id] : ids.filter((id) => id !== s.id))
                  }
                />
                <button
                  aria-pressed={current?.id === s.id}
                  onClick={() => {
                    read(s.id)
                    note('')
                  }}
                >
                  <small>
                    <AgentIcon id={s.agentId} size={14} />
                    {agentName(s.agentId)} · {s.id}
                  </small>
                  <strong>{s.title}</strong>
                  <span>
                    {branch(s, project)}
                    {s.reclaimed ? ' · 已清理' : ''}
                  </span>
                </button>
              </div>
            ))}
          </div>
        </div>
        {current ? (
          <ArchiveRecord key={current.id} session={current} project={project} />
        ) : (
          <p>{term ? '未找到匹配的会话' : '该项目暂无归档会话'}</p>
        )}
      </div>
      <footer className="archive-actions">
        <button disabled={nav.busy} onClick={back}>
          返回项目
        </button>
        {message ? (
          <span className="space-outcome" role="status">
            {message}
          </span>
        ) : (
          current && (
            <span>
              {checked.length ? '已选 ' + checked.length + ' 个会话 · ' : ''}
              {newCount
                ? '恢复时新建 ' + newCount + ' 个工作区，原文件不会恢复'
                : '恢复后保留原工作区'}
            </span>
          )
        )}
        <button disabled={nav.busy} onClick={nav.close}>
          完成
        </button>
        {targets.length > 0 && (
          <button className="primary" disabled={nav.disabled} onClick={restore}>
            {checked.length ? '恢复所选' : '恢复此会话'}
          </button>
        )}
      </footer>
    </Dialog>
  )
}
