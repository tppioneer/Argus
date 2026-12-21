import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowRightLeft, CheckCircle2, Eye, GitBranch } from 'lucide-react'
import { agentName, type Agent } from '../client/agents.js'
import type { OriginRecord } from '../client/handoff-history.js'
import { AgentIcon } from './Agent.js'
import { Inspector, type InspectorView } from './Inspector.js'
import { ResultSummary } from './Results.js'
import './origin-history.css'

export function OriginHistory({
  record,
  target,
  back,
}: {
  record: OriginRecord
  target: Agent
  back: () => void
}) {
  const { marker, transfer, messages, result } = record
  const [view, setView] = useState<InspectorView | null>(null)
  const reader = useRef<HTMLDivElement>(null)
  const resume = useRef<HTMLButtonElement>(null)
  const anchor = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const el = reader.current!
    el.scrollTop = el.scrollHeight
    resume.current?.focus({ preventScroll: true })
  }, [])
  function closeDetails() {
    setView(null)
    requestAnimationFrame(() => anchor.current?.focus({ preventScroll: true }))
  }
  return (
    <div
      className="thread-split origin-history"
      role="region"
      aria-label="原会话只读记录"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return
        e.preventDefault()
        if (view) closeDetails()
        else back()
      }}
    >
      <div className="conversation">
        <header className="toolbar thread-title">
          <strong>{marker.title}</strong>
          <GitBranch size={15} />
          {transfer.branch}
          <span className="origin-label">
            <Eye size={14} />
            交接时 · 只读
          </span>
        </header>
        <div className="reader" ref={reader}>
          <article>
            {messages.map((m) => {
              if (m.answered)
                return (
                  <div key={m.id} className="answered">
                    <CheckCircle2 size={16} />
                    {m.text}
                    <small>已确认</small>
                  </div>
                )
              if (m.role === 'user')
                return (
                  <p key={m.id} className="user-message">
                    {m.text}
                  </p>
                )
              if (m.role === 'agent')
                return (
                  m.text && (
                    <section key={m.id} className="reply">
                      <h3>
                        <AgentIcon id={transfer.agentId} size={23} />
                        {agentName(transfer.agentId)}
                        <small>{marker.modelId}</small>
                      </h3>
                      <p>{m.text}</p>
                    </section>
                  )
                )
              return (
                <p key={m.id} className="activity">
                  {m.role === 'tool' && '工具调用 · '}
                  {m.text}
                </p>
              )
            })}
            {result && (
              <ResultSummary
                history={[result]}
                open={(v) => {
                  anchor.current = document.activeElement as HTMLElement
                  setView(v)
                }}
              />
            )}
          </article>
        </div>
        <div className="origin-return">
          <div>
            <ArrowRightLeft size={16} />
            已交给 {agentName(target)} 继续
            <button ref={resume} onClick={back}>
              前往接手会话 <ArrowRight size={16} />
            </button>
          </div>
          <p>已移交，当前仅显示交接时的只读记录</p>
        </div>
      </div>
      {result && view && (
        <Inspector result={result} view={view} onChange={setView} close={closeDetails} />
      )}
    </div>
  )
}
