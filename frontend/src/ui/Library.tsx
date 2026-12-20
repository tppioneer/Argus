import { useState } from 'react'
import { ArrowRightLeft, History, Pin } from 'lucide-react'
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
  if (!nav.state.openCode || !session.turnId || session.history) return null
  return (
    <>
      <button
        className="transfer"
        aria-label="切换 Agent"
        title="切换 Agent"
        onClick={() => toggle(true)}
      >
        <ArrowRightLeft size={17} />
      </button>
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
  return (
    <Dialog title="历史会话预览" close={close} busy={nav.busy}>
      <div className="past-detail">
        <h3>{session.title}</h3>
        <small>
          {agentName(session.agentId)} · {session.modelId} · {session.threadId}
        </small>
        {session.messages.map((m) => (
          <p key={m.id}>
            <b>
              {m.role === 'user' ? '我' : m.role === 'agent' ? agentName(session.agentId) : '记录'}
            </b>
            {m.text}
          </p>
        ))}
      </div>
      <footer>
        <button onClick={close}>关闭预览</button>
        <button
          className="primary"
          disabled={nav.disabled}
          onClick={() => nav.organize([session.id], 'moveIn', close)}
        >
          移入项目会话
        </button>
      </footer>
    </Dialog>
  )
}
export function HistoryTree({ sessions, nav }: { sessions: Session[]; nav: Navigation }) {
  const [preview, show] = useState<Session>()
  const history = sessions.filter((s) => s.history)
  if (!history.length) return null
  return (
    <details className="past-tree">
      <summary>
        <History size={14} />
        历史会话 {history.length}
      </summary>
      {history.map((s) => (
        <button key={s.id} onClick={() => show(s)} title={agentName(s.agentId)}>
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
