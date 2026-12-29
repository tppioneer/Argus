import { ConversationScene } from './ScenePicker.js'
import { useTranscript, UserMessage, ReplyActions } from './Transcript.js'
import { InCaption } from './WindowSlots.js'
import { SessionMenu } from './SessionMenu.js'
import { AgentReply } from './PerformanceReply.js'
import { Allocation } from './Allocation.js'
import { changedFiles, destination } from '../client/actions.js'
import { waitingFor } from '../client/pool.js'
import { Speaker, ToolTrace } from './MessageParts.js'
import { agentName } from '../client/agents.js'
import { RichReply } from './RichReply.js'
import { readOrigin, type OriginRecord } from '../client/handoff-history.js'
import { OriginHistory } from './OriginHistory.js'
import { HandoffCard } from './Handoff.js'
import { currentChoice } from '../client/handoff.js'
import { Transfer } from './Library.js'
import { Inspector, MessageInspector, type InspectorView } from './Inspector.js'
import { repairs } from '../client/results.js'
import { ResultSummary } from './Results.js'
import { Fragment, useLayoutEffect, useRef, useState } from 'react'
import { CirclePause, FileText, GitBranch, LoaderCircle, RotateCcw, Zap } from 'lucide-react'
import type { Project, Session } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'
import { Status } from './Sessions.js'
import { Question, Receipt } from './Question.js'
import { ThreadComposer } from './ThreadComposer.js'

import './thread.css'
import { ReportCard } from './Report.js'

export function Thread({
  back,
  session,
  project,
  positions,
  nav,
}: {
  back?: React.ReactNode
  session: Session
  project: Project
  positions: Map<string, number>
  nav: Navigation
}) {
  const { pending, status, id, messages } = session
  const history = repairs(session, project)
  const count =
    !session.archived && !session.planPausedUntil && !pending && status === 'completed'
      ? changedFiles(nav.state, session)
      : 0
  const [allocation, showAllocation] = useState(false)
  type Attachment = { messageId: string; index: number }
  const [panel, setView] = useState<InspectorView | Attachment | null>(null)
  const view = panel && 'turnId' in panel ? panel : null
  const attachment = panel && 'messageId' in panel ? panel : null
  const source =
    attachment && messages.find((m) => m.id === attachment.messageId)?.sources?.[attachment.index]
  const result = history.find((r) => r.turnId === view?.turnId)
  const origin = useRef<HTMLElement | null>(null)
  function openResult(next: InspectorView | Attachment) {
    origin.current = document.activeElement as HTMLElement
    setView(next)
  }
  function closeResult() {
    setView(null)
    requestAnimationFrame(() => origin.current?.focus({ preventScroll: true }))
  }
  const reader = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const historySlice = useTranscript(id, messages, (m) => m.role === 'user', reader, follow)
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
      // Expanding a trace is a reading action. Keep its trigger in view.
      if (follow.current && !el.querySelector('.work-trace button[aria-expanded=true]:focus'))
        jump()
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
  const [past, remember] = useState<OriginRecord>()
  const trigger = useRef<HTMLElement | null>(null)
  function returnToThread() {
    remember(undefined)
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }
  const running = status === 'running'
  // A quick submission appends a request and its Mock receipt in a single transaction.
  // Keep the report and results above those messages so the latest reply stays visible.
  let resultIndex = messages.length
  while (
    resultIndex >= 2 &&
    messages[resultIndex - 2]?.submission &&
    messages[resultIndex - 1]?.role === 'agent'
  ) {
    resultIndex -= 2
  }
  const results = (
    <>
      {session.reports.map((r) => (
        <ReportCard key={r.id} report={r} project={project} nav={nav} />
      ))}
      {!session.archived &&
        session.phase === 'analysis' &&
        ['completed', 'idle'].includes(status) &&
        !pending &&
        !session.queue?.length &&
        !!currentChoice(session) && (
          <button
            className="retry"
            disabled={nav.disabled || !!nav.blocked}
            onClick={nav.generateReport}
          >
            <FileText size={15} />
            {session.reports.length ? '重新生成报告' : '生成分析报告'}
          </button>
        )}
      <ResultSummary history={history} open={openResult} active={view?.turnId} />
    </>
  )
  const live = (
    <div className="thread-split" inert={!!past}>
      <div className="conversation">
        <ConversationScene />
        <InCaption>
          <header className="toolbar thread-title">
            {back}
            <SessionMenu key={session.id} session={session} nav={nav} />
            <GitBranch size={15} />
            {session.archivedBranch ?? (session.reclaimed ? '原分支未记录' : project.branch)}
            {session.planPausedUntil ? (
              <span className="status waiting">额度暂停</span>
            ) : session.assignment ? (
              <span className="status waiting">待分配</span>
            ) : running ? (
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
            {session.automatic && session.schedule?.assigned && (
              <button className="allocation-link" onClick={() => showAllocation(true)}>
                模型占用
              </button>
            )}
          </header>
        </InCaption>
        {allocation && (
          <Allocation
            nav={nav}
            project={project}
            session={session}
            close={() => showAllocation(false)}
          />
        )}
        <div className="reader" ref={reader} onScroll={track}>
          <article>
            {session.assignment && (
              <>
                <p className="user-message">{session.assignment.text}</p>
                <section className="question">
                  <strong>
                    自动轮询 · {session.assignment.paused ? '排队已暂停' : '等待空闲模型'}
                  </strong>
                  <p>
                    任务已保留。
                    {session.assignment.paused
                      ? '选择继续后才会分配。'
                      : waitingFor(session.schedule?.waiting) + '。有可用名额后会自动开始。'}
                  </p>
                  {session.assignment.paused && (
                    <button
                      className="primary"
                      disabled={nav.disabled}
                      onClick={() => nav.resumeAuto(session.id)}
                    >
                      继续分配
                    </button>
                  )}
                </section>
              </>
            )}
            {historySlice.earlier}
            {historySlice.visible.map((m, relative) => {
              const index = relative + historySlice.offset
              if (m.transfer)
                return (
                  <HandoffCard
                    key={m.id}
                    info={m.transfer}
                    session={session}
                    review={
                      m.originView
                        ? () => {
                            trigger.current = document.activeElement as HTMLElement
                            remember(readOrigin(nav.state, session, m))
                          }
                        : undefined
                    }
                  />
                )
              if (m.answer) return <Receipt key={m.id} message={m} />
              if (m.role === 'user')
                return (
                  <Fragment key={m.id}>
                    {index === resultIndex && results}
                    <UserMessage text={m.text}>
                      {m.submission && (
                        <small className="commit-meta">
                          <GitBranch size={14} />
                          {m.submission.method} → {destination(m.submission)} ·{' '}
                          {m.submission.sync ? '同步并 rebase' : '无需同步'}
                        </small>
                      )}
                      {m.decision?.value === 'revise' && <small>补充要求</small>}
                      {m.guidance && (
                        <small>
                          <Zap size={13} />
                          立即引导
                        </small>
                      )}
                      {m.text}
                    </UserMessage>
                  </Fragment>
                )
              if (m.role === 'tool') {
                if (messages[index - 1]?.role === 'tool') return null
                const extra: string[] = []
                for (let j = index + 1; messages[j]?.role === 'tool'; j++)
                  extra.push(messages[j]!.text)
                const toolKey = JSON.stringify([id, m.id])
                return (
                  <ToolTrace
                    more={extra}
                    key={m.id}
                    text={m.text}
                    open={nav.expandedTools.has(toolKey)}
                    remember={(v) =>
                      v ? nav.expandedTools.add(toolKey) : nav.expandedTools.delete(toolKey)
                    }
                  />
                )
              }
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
                  <Speaker
                    id={session.agentId}
                    name={agentName(session.agentId)}
                    model={session.modelId}
                  />
                  <AgentReply
                    streaming={active}
                    message={m}
                    apps={nav.state.openWith}
                    reveal={(index) => openResult({ messageId: m.id, index })}
                    active={attachment?.messageId === m.id ? attachment.index : undefined}
                  >
                    {m.rich === 'login-example' && <RichReply nav={nav} />}
                  </AgentReply>
                  {!active && m.text && <ReplyActions text={m.text} />}
                </section>
              )
            })}
            {resultIndex === messages.length && results}
            {pending && <Question pending={pending} nav={nav} />}
            {!session.archived &&
              (status === 'stopped' || status === 'failed') &&
              session.phase === 'analysis' && (
                <button
                  className="retry"
                  disabled={nav.disabled || !!nav.blocked}
                  onClick={session.reportInterrupted ? nav.generateReport : nav.retry}
                >
                  <RotateCcw size={14} />
                  {session.reportInterrupted ? '重试生成报告' : '重试分析'}
                </button>
              )}
          </article>
        </div>
        {!session.archived && (
          <div className={session.planPausedUntil ? 'quota-strip' : 'wheel-anchor'}>
            {session.planPausedUntil && (
              <div role="status">
                <CirclePause size={18} />
                <strong>{agentName(session.agentId)} 套餐额度已用尽</strong>
                <span>
                  预计{' '}
                  {new Date(session.planPausedUntil).toLocaleTimeString('zh-CN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                  })}{' '}
                  恢复
                </span>
              </div>
            )}
            {count > 0 && (
              <div className="commit-context">
                <GitBranch size={14} />
                <span>{project.branch}</span>
                {count} 个文件有改动
              </div>
            )}
            <Transfer nav={nav} session={session} />
          </div>
        )}
        {session.archived ? (
          <div className="archive-note">
            已归档 · {session.reclaimed ? '模拟工作区已清理' : '保留原工作区'}
            <button
              className="primary"
              disabled={nav.disabled}
              onClick={() =>
                nav.manageSpace(project.id, [session.id], { action: 'restore' }, () => {})
              }
            >
              恢复会话
            </button>
          </div>
        ) : (
          <ThreadComposer session={session} nav={nav} below={below} jump={jump} />
        )}
      </div>
      {source && attachment && (
        <MessageInspector
          key={JSON.stringify(attachment)}
          review={{
            key: JSON.stringify([id, attachment.messageId, attachment.index]),
            attention: nav.attention,
          }}
          file={source}
          close={closeResult}
        />
      )}
      {view && result && (
        <Inspector
          review={{ key: JSON.stringify([id, view.turnId, view.path]), attention: nav.attention }}
          result={result}
          view={view}
          onChange={setView}
          close={closeResult}
        />
      )}
    </div>
  )
  return (
    <>
      {live}
      {past && <OriginHistory record={past} target={session.agentId} back={returnToThread} />}
    </>
  )
}
