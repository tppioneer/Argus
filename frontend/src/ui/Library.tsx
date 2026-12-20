import { Wheel } from './Actions.js'
import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { enterToSend } from './enterToSend.js'
import { History, Pin, GitBranch, ArrowUp, FolderInput } from 'lucide-react'
import { agentName, type Agent } from '../client/agents.js'
import type { Session } from '../contracts/argus.js'
import { AgentIcon } from './Agent.js'
import { Dialog } from './Controls.js'
import type { Navigation } from './useNavigation.js'
import './library.css'
export function OpenCodeSettings({ nav }: { nav: Navigation }) {
  const [index, choose] = useState(false)
  const enabled = nav.state.openCode
  return (
    <div className="library-settings">
      <strong>
        <AgentIcon id="opencode" /> OpenCode
      </strong>
      <small>
        {enabled ? '已接入' : '已检测 · 模拟'} ·{' '}
        {enabled?.indexHistory ? '已索引样例历史' : '不访问本机历史'}
      </small>
      {!enabled?.indexHistory && (
        <div>
          <label>
            <input type="checkbox" checked={index} onChange={(e) => choose(e.target.checked)} />
            索引当前和后续项目的模拟历史
          </label>
          <button
            disabled={nav.disabled || (!!enabled && !index)}
            onClick={() => nav.connectOpenCode(index)}
          >
            {enabled ? '索引历史' : '接入 OpenCode'}
          </button>
        </div>
      )}
    </div>
  )
}
export function Transfer({ session, nav }: { session: Session; nav: Navigation }) {
  const [open, toggle] = useState(false)
  const target: Agent = session.agentId === 'codex' ? 'opencode' : 'codex'
  if (!session.turnId || session.history) return null
  return (
    <>
      <Wheel nav={nav} session={session} transfer={() => toggle(true)} />
      {open && (
        <Dialog title="切换 Agent" close={() => toggle(false)} busy={nav.busy}>
          <div className="transfer-info">
            <strong>
              <AgentIcon id={session.agentId} />
              {agentName(session.agentId)} → <AgentIcon id={target} />
              {agentName(target)}
            </strong>
            <p>
              {nav.project?.name} · {session.title}
            </p>
            <p>
              在同一项目新开模拟会话，带上原问题、最近分析、业务选择和报告引用。原会话保留，未发送的草稿、排队消息和权限不会转移。
            </p>
            {nav.error && <p role="alert">{nav.error}</p>}
          </div>
          <footer>
            <button onClick={() => toggle(false)}>取消</button>
            <button className="primary" disabled={nav.disabled} onClick={() => nav.handoff(target)}>
              交给 {agentName(target)} 继续
            </button>
          </footer>
        </Dialog>
      )}
    </>
  )
}
export function ArchivePreview({
  session,
  nav,
  close,
}: {
  session: Session
  nav: Navigation
  close: () => void
}) {
  const draft = nav.historyDraft(session)
  const scroll = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = scroll.current
    if (el) el.scrollTop = el.scrollHeight
  }, [session.id])
  const project = nav.state.projects.find((p) => p.id === session.projectId)
  const agent = agentName(session.agentId)
  const canSend = !!draft.text.trim() && nav.online && !nav.disabled
  const send = () => {
    if (canSend) draft.send(close)
  }
  return createPortal(
    <Dialog drawer title="历史会话预览" close={close} busy={nav.busy}>
      <h3>{session.title}</h3>
      <div className="past-meta">
        <AgentIcon id={session.agentId} />
        {agent}
        <GitBranch size={15} />
        {session.workspace?.branch ?? project?.branch}
        <small>{session.workspace ? '工作区分支' : '项目分支'}</small>
        <span>{session.modelId}</span>
      </div>
      <div className="past-detail" ref={scroll}>
        {session.messages.map((m) => (
          <div key={m.id} className={'past-' + m.role}>
            {m.role === 'agent' && (
              <strong>
                <AgentIcon id={session.agentId} />
                {agent}
              </strong>
            )}
            <p>
              {m.text || m.sources?.map((file) => file.path).join('、') || '在完整会话查看附件'}
            </p>
          </div>
        ))}
      </div>
      <button
        className="past-move"
        disabled={nav.disabled}
        onClick={() => nav.organize([session.id], 'moveIn', close)}
      >
        <FolderInput size={17} />
        移入项目会话
      </button>
      {nav.error && <small role="alert">{nav.error}</small>}
      <div className="past-composer">
        <textarea
          aria-label="历史会话草稿"
          placeholder="继续这条会话…"
          value={draft.text}
          readOnly={nav.disabled}
          onChange={(event) => draft.edit(event.target.value)}
          onKeyDown={(event) => enterToSend(event, send)}
        />
        <div>
          <AgentIcon id={session.agentId} />
          {agent}
          <button
            aria-label="发送并移入项目"
            className="primary"
            disabled={!canSend}
            onClick={send}
          >
            <ArrowUp size={19} />
          </button>
        </div>
      </div>
      <small className="past-tip">发送成功后自动移到项目列表。Mock · 模拟数据</small>
    </Dialog>,
    document.body,
  )
}
export function HistoryTree({ sessions, nav }: { sessions: Session[]; nav: Navigation }) {
  const [previewId, show] = useState<string>()
  const history = sessions.filter((s) => s.history)
  const preview = history.find((s) => s.id === previewId)
  if (!history.length) return null
  return (
    <details className="past-tree">
      <summary>
        <History size={14} />
        历史会话 {history.length}
      </summary>
      {history.map((s) => (
        <button key={s.id} onClick={() => show(s.id)} title={agentName(s.agentId)}>
          <AgentIcon id={s.agentId} />
          <span>{s.title}</span>
        </button>
      ))}
      {preview && <ArchivePreview session={preview} nav={nav} close={() => show(undefined)} />}
    </details>
  )
}
export function SessionPin({ session, nav }: { session: Session; nav: Navigation }) {
  return (
    <button
      className="pin-session"
      aria-label={session.pinned ? '取消置顶' : '置顶会话'}
      title={session.pinned ? '取消置顶' : '置顶会话'}
      aria-pressed={!!session.pinned}
      disabled={nav.disabled}
      onClick={() => nav.organize([session.id], session.pinned ? 'unpin' : 'pin', () => {})}
    >
      <Pin size={15} />
    </button>
  )
}
