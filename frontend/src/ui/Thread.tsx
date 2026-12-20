import { useLayoutEffect, useRef, useState } from 'react'
import {
  ChevronRight,
  FileSearch,
  FileText,
  GitBranch,
  LoaderCircle,
  RotateCcw,
  Zap,
} from 'lucide-react'
import type { Project, Session } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'
import { Status } from './Sessions.js'
import { Question, Receipt } from './Question.js'
import { ThreadComposer } from './ThreadComposer.js'
import { CodexIcon } from './Workspace.js'
import './thread.css'
import { ReportCard } from './Report.js'

export function Thread({
  session,
  project,
  positions,
  nav,
}: {
  session: Session
  project: Project
  positions: Map<string, number>
  nav: Navigation
}) {
  const { pending, status, id, messages } = session
  const reader = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const [below, setBelow] = useState(false)
  function track() {
    const el = reader.current!
    follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24
    setBelow(!follow.current)
  }
  function jump() {
    const el = reader.current!
    el.scrollTop = el.scrollHeight
    track()
  }
  useLayoutEffect(() => {
    const el = reader.current!
    el.scrollTop = positions.get(id) ?? el.scrollHeight
    track()
    const observer = new ResizeObserver(() => {
      if (follow.current) jump()
      else track()
    })
    observer.observe(el)
    observer.observe(el.firstElementChild!)
    return () => {
      observer.disconnect()
      if (follow.current) positions.delete(id)
      else positions.set(id, el.scrollTop)
    }
  }, [id, positions])
  const running = status === 'running'
  return (
    <div className="conversation">
      <header className="toolbar thread-title">
        <strong>{session.title}</strong>
        <GitBranch size={15} />
        {project.branch}
        {running ? (
          <span className="status running" role="status">
            <LoaderCircle size={15} />
            {nav.stopping
              ? '停止中'
              : session.preparingReport
                ? '生成报告中'
                : session.phase === 'analysis'
                  ? '只读分析中'
                  : '修复中'}
          </span>
        ) : (
          <Status status={status} />
        )}
      </header>
      <div className="reader" ref={reader} onScroll={track}>
        <article>
          {messages.map((m, index) => {
            if (m.answer) return <Receipt key={m.id} message={m} />
            if (m.role === 'user')
              return (
                <p className="user-message" key={m.id}>
                  {m.guidance && (
                    <small>
                      <Zap size={13} />
                      立即引导
                    </small>
                  )}
                  {m.text}
                </p>
              )
            if (m.role === 'tool')
              return (
                <details className="tool" key={m.id}>
                  <summary>
                    <FileSearch size={16} />
                    工具调用 · {m.text.split('，')[0]}
                    <ChevronRight size={14} />
                  </summary>
                  <p>{m.text}</p>
                </details>
              )
            if (m.role === 'system')
              return (
                <p className="activity" key={m.id}>
                  {m.text}
                </p>
              )
            const active = running && index === messages.length - 1
            if (!m.text && !active) return null
            return (
              <section className="reply" key={m.id}>
                <h3>
                  <CodexIcon size={23} />
                  Codex <small>{session.modelId}</small>
                </h3>
                <p className={active ? 'streaming' : ''}>{m.text || '正在分析…'}</p>
              </section>
            )
          })}
          {session.reports.map((r) => (
            <ReportCard key={r.id} report={r} project={project} nav={nav} />
          ))}
          {session.phase === 'analysis' &&
            ['completed', 'idle'].includes(status) &&
            !pending &&
            !session.queue?.length &&
            messages.some((m) => m.answer) && (
              <button
                className="retry"
                disabled={nav.disabled || !!nav.blocked}
                onClick={nav.generateReport}
              >
                <FileText size={15} />
                {session.reports.length ? '重新生成报告' : '生成分析报告'}
              </button>
            )}
          {session.outcomes.map((r) => (
            <details key={r.turnId}>
              <summary>
                修改结果 · {r.changes.length} 个文件 · <Status status={r.status} />
              </summary>
              {r.changes.map((c) => c.path).join('\n')}
              <p>{r.verification.output}</p>
            </details>
          ))}
          {pending && <Question pending={pending} nav={nav} />}
          {(status === 'stopped' || status === 'failed') && session.phase === 'analysis' && (
            <button className="retry" disabled={nav.disabled || !!nav.blocked} onClick={nav.retry}>
              <RotateCcw size={14} />
              重试分析
            </button>
          )}
        </article>
      </div>
      <ThreadComposer session={session} nav={nav} below={below} jump={jump} />
    </div>
  )
}
