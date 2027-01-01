import { useState } from 'react'
import {
  CheckCircle2,
  GitBranch,
  FolderGit2,
  Info,
  ArrowRight,
  LoaderCircle,
  SquarePen,
} from 'lucide-react'
import type { Session, TransferInfo } from '../contracts/argus.js'
import { agentName, modelsFor } from '../client/agents.js'
import { choiceLabel, handoffContext, handoffText } from '../client/handoff.js'
import { AgentIcon } from './Agent.js'
import { Dialog } from './Controls.js'
import type { Navigation } from './useNavigation.js'
import './handoff.css'

function Context({ info }: { info: ReturnType<typeof handoffContext> }) {
  return (
    <>
      <p>{info.prompt}</p>
      {info.choice && (
        <p className="agreed">
          <CheckCircle2 size={15} /> 已确认 · {choiceLabel(info.choice)}
        </p>
      )}
      {info.analysis && <p className="brief-analysis">{info.analysis}</p>}
      {info.reportId && <small>报告引用 · {info.reportId}</small>}
    </>
  )
}

export function HandoffCard({
  info,
  session,
  review,
}: {
  info: TransferInfo
  session: Session
  review?: () => void
}) {
  return (
    <section className="handoff-card">
      <strong>
        <AgentIcon id={info.agentId} />
        {agentName(info.agentId)} →
        <AgentIcon id={session.agentId} />
        {agentName(session.agentId)}
        {review ? (
          <button className="origin-link" onClick={review}>
            原会话 ↗
          </button>
        ) : (
          <small>来自 {info.from}</small>
        )}
      </strong>
      <Context info={info} />
      {info.summaryOnly &&
        session.status === 'running' &&
        session.messages.at(-2)?.transfer === info && <Moving text="正在整理移交摘要（模拟）" />}
      {info.note && <p className="handoff-comment">交接备注 · {info.note}</p>}
      <div className="handoff-path">
        <GitBranch size={14} />
        {info.branch === info.destination ? info.branch : info.branch + ' → ' + info.destination}
        <span>{info.path}</span>
      </div>
    </section>
  )
}

export function HandoffDialog({
  session,
  nav,
  close,
}: {
  session: Session
  nav: Navigation
  close: () => void
}) {
  const [note, setNote] = useState('')
  const [review, setReview] = useState(false)
  const [editing, setEditing] = useState(false)
  const target = session.agentId === 'codex' ? 'opencode' : 'codex'
  const project = session.workspace ?? nav.project!
  const model = modelsFor(nav.state, target)[0]
  const context = handoffContext(session)
  const initial = handoffText({
    ...context,
    from: session.id,
    agentId: session.agentId,
    branch: project.branch,
    destination: project.branch,
    path: project.path,
    priorReports: 0,
  })
  const [body, setBody] = useState(initial)
  const enabled = !nav.disabled && nav.online && !!model && !!body.trim()
  return (
    <Dialog title="移交 Agent" close={close} busy={nav.busy}>
      <div className="handoff-body">
        <HandoffRoute
          from={session.agentId}
          label={agentName(session.agentId)}
          project={project.name}
          title={session.title}
          path={project.path}
          branch={project.branch}
        >
          <div className="handoff-option">
            <AgentIcon id={target} />
            {agentName(target)}
            <small>{model}</small>
          </div>
        </HandoffRoute>
        {session.workspace && (
          <p className="handoff-warning">
            从项目 {nav.project?.branch} 新建独立工作区，原分支的模拟改动留在原会话。
          </p>
        )}
        <div className="handoff-label">
          <strong>移交内容</strong>
          <button onClick={() => setEditing(!editing)}>
            <SquarePen size={14} />
            {editing ? '完成编辑' : '查看并编辑正文'}
          </button>
        </div>
        {editing ? (
          <textarea
            className="handoff-editor"
            aria-label="移交正文"
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        ) : (
          <div className="handoff-summary">
            {body === initial ? <Context info={context} /> : <p>{body}</p>}
          </div>
        )}
        <label className="handoff-check">
          <input type="checkbox" checked={review} onChange={(e) => setReview(e.target.checked)} />
          由接手 Agent 先整理摘要，等我确认后再继续
        </label>
        <label>
          下一步 <small>（选填）</small>
          <textarea
            aria-label="交接备注"
            value={note}
            disabled={nav.busy}
            onChange={(e) => setNote(e.target.value)}
            placeholder="补充希望接手 Agent 优先处理的事项…"
          />
        </label>
        <div className="handoff-privacy">
          <Info size={14} />
          保留原会话。未发草稿、排队消息和原有授权不移交。
        </div>
        {nav.error && <p role="alert">{nav.error}</p>}
      </div>
      <footer>
        <button disabled={nav.busy} onClick={close}>
          取消
        </button>
        <button
          className="primary"
          disabled={!enabled}
          onClick={() => nav.handoff(target, note, review, body !== initial ? body : undefined)}
        >
          {nav.busy ? (
            <Moving text="正在新建会话并发送" />
          ) : review ? (
            '新建会话并整理摘要'
          ) : (
            '新建会话并发送'
          )}
        </button>
      </footer>
    </Dialog>
  )
}

export function Moving({ text }: { text: string }) {
  return (
    <span className="handoff-loading" role="status">
      <LoaderCircle size={16} />
      {text}
    </span>
  )
}
export function HandoffRoute({
  from,
  label,
  project,
  title,
  path,
  branch,
  children,
}: {
  from: string
  label: string
  project: string
  title: string
  path: string
  branch?: string
  children: React.ReactNode
}) {
  return (
    <>
      <div className="handoff-scope" title={path}>
        <FolderGit2 size={15} />
        <span>
          {project} / {title}
        </span>
        {branch && (
          <>
            <GitBranch size={14} />
            {branch}
          </>
        )}
      </div>
      <div className="handoff-route">
        <div className="handoff-option">
          <AgentIcon id={from} />
          {label}
          <small>当前</small>
        </div>
        <ArrowRight size={17} />
        {children}
      </div>
    </>
  )
}
