import { useState } from 'react'
import { CheckCircle2, GitBranch, FolderGit2, Info } from 'lucide-react'
import type { Session, TransferInfo } from '../contracts/argus.js'
import { agentName, modelsFor } from '../client/agents.js'
import { choiceLabel, handoffContext, handoffTargets } from '../client/handoff.js'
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
  const [existing, setExisting] = useState(false)
  const [selected, select] = useState<Session>()
  const [note, setNote] = useState('')
  const target = session.agentId === 'codex' ? 'opencode' : 'codex'
  const project = session.workspace ?? nav.project!
  const model = modelsFor(nav.state, target)[0]
  const available = handoffTargets(nav.state, session, target)
  const destination = available.find((s) => s.id === selected?.id && s.turnId === selected?.turnId)
  const enabled = !nav.disabled && nav.online && !!model && (!existing || !!destination)
  const context = handoffContext(session)
  return (
    <Dialog title="切换 Agent" close={close} busy={nav.busy}>
      <div className="handoff-body">
        <div className="handoff-scope" title={project.path}>
          <FolderGit2 size={15} />
          {project.name}
          <GitBranch size={14} />
          {project.branch}
        </div>
        <HandoffTabs existing={existing} setExisting={setExisting} />
        <div className="handoff-rows">
          {!existing ? (
            <div className="handoff-option chosen">
              <AgentIcon id={target} size={24} />
              <div>
                {agentName(target)}
                <small>{model}</small>
              </div>
              <CheckCircle2 size={17} />
            </div>
          ) : available.length ? (
            available.map((s) => (
              <button
                key={s.id}
                className="handoff-option"
                aria-pressed={destination?.id === s.id}
                onClick={() => select(s)}
              >
                <AgentIcon id={s.agentId} size={24} />
                <div>
                  {s.title}
                  <small>
                    {agentName(s.agentId)} · {s.modelId} · {s.id}
                  </small>
                </div>
                {destination?.id === s.id && <CheckCircle2 size={17} />}
              </button>
            ))
          ) : (
            <p>当前目录和分支下没有空闲的 {agentName(target)} 会话。</p>
          )}
        </div>
        {session.workspace && !existing && (
          <p className="handoff-warning">
            从项目 {nav.project?.branch} 新建独立工作区，原分支的模拟改动留在原会话。
          </p>
        )}
        <strong>交接内容 · {agentName(session.agentId)}</strong>
        <div className="handoff-summary">
          <Context info={context} />
        </div>
        <label>
          交接备注 <small>选填</small>
          <textarea
            aria-label="交接备注"
            value={note}
            disabled={nav.busy}
            onChange={(e) => setNote(e.target.value)}
            placeholder="补充下一步的要求，例如先验证回调超时…"
          />
        </label>
        <div className="handoff-privacy">
          <Info size={14} />
          保留原会话。草稿、排队消息和权限不转移。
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
          onClick={() => nav.handoff(target, note, existing ? destination : undefined)}
        >
          交给 {agentName(target)} 继续
        </button>
      </footer>
    </Dialog>
  )
}

export function HandoffTabs({
  existing,
  setExisting,
}: {
  existing: boolean
  setExisting: (value: boolean) => void
}) {
  return (
    <div className="handoff-tabs">
      <button aria-pressed={!existing} onClick={() => setExisting(false)}>
        新会话
      </button>
      <button aria-pressed={existing} onClick={() => setExisting(true)}>
        已有会话
      </button>
    </div>
  )
}
