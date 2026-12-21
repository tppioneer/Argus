import { AgentIcon } from './Agent.js'
import { agentName } from '../client/agents.js'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ChevronRight, Inbox } from 'lucide-react'
import type { Snapshot } from '../contracts/argus.js'
import { requestKey, type Navigation } from './useNavigation.js'
import { ProjectIcon } from './Workspace.js'
import { Question, Receipt } from './Question.js'
import './inbox.css'

export function InboxView({
  state,
  nav,
  notice,
}: {
  state: Snapshot
  nav: Navigation
  notice: ReactNode
}) {
  const [existing] = useState(
    () => new Set(state.sessions.flatMap((s) => s.messages.map((m) => m.id))),
  )
  const [done, setDone] = useState(false)
  const [detail, setDetail] = useState(false)
  const [selected, select] = useState(() => {
    const p = state.sessions.find((s) => s.pending)?.pending
    return nav.inboxStart || (p ? requestKey(p) : '')
  })
  const list = useRef<HTMLElement>(null)
  const returnList = useRef<HTMLButtonElement>(null)
  const opened = useRef('')
  const back = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    back.current?.focus({ preventScroll: true })
  }, [])
  const waiting = state.sessions.flatMap((s) =>
    s.pending ? [{ s, p: s.pending, key: requestKey(s.pending) }] : [],
  )
  const history = state.sessions.flatMap((s) =>
    s.messages
      .filter((m) => m.answer || m.decision)
      .reverse()
      .map((m) => ({ s, m, key: m.id })),
  )
  const items = done ? history : waiting
  const current = items.find((row) => row.key === selected) ?? items[0]
  useLayoutEffect(() => {
    if (current && current.key !== selected) select(current.key)
  }, [current?.key, selected])
  useLayoutEffect(() => {
    if (!opened.current) return
    if (detail) {
      if (!returnList.current?.getClientRects().length) return
      if (current?.key !== opened.current) {
        setDetail(false)
        return
      }
      returnList.current.focus()
      return
    }
    opened.current = ''
    const target =
      list.current?.querySelector<HTMLButtonElement>('.inbox-row[aria-pressed=true]') ??
      list.current?.querySelector<HTMLButtonElement>('.switch [aria-pressed=true]')
    target?.focus()
  }, [detail, current?.key])
  const session = current?.s
  const project = session?.workspace ?? state.projects.find((p) => p.id === session?.projectId)
  const decisions = history.filter((row) => row.m.decision && !existing.has(row.m.id))
  const recap =
    !done && decisions.length > 0 ? (
      <div className="inbox-recap">
        <h3>本轮决定</h3>
        {decisions.map(({ s, m }) => {
          const d = m.decision!
          return (
            <div key={m.id}>
              <b>
                {s.title}
                <small>
                  {state.projects.find((p) => p.id === s.projectId)?.name} · {s.id}
                </small>
              </b>
              <span>
                {d.request.kind === 'proposal' && '方案 v' + d.request.reportVersion + ' · '}
                {
                  {
                    revise: '已要求调整',
                    approve: '已批准修改',
                    reject: '已拒绝修改',
                    allowOnce: '已允许单次验证',
                    deny: '已拒绝验证',
                  }[d.value]
                }
              </span>
            </div>
          )
        })}
        <small>这里只记录你的决定，执行结果请在原会话查看。</small>
        <button className="primary" onClick={nav.close}>
          回到原来的位置
        </button>
      </div>
    ) : null
  const empty = (
    <div className="empty">
      <Inbox size={28} />
      {done ? '暂无已处理事项' : '暂无待处理事项'}
    </div>
  )
  return (
    <section className={'inbox-view ' + (detail ? 'detail' : '')} aria-label="待处理中心">
      <header className="toolbar">
        待处理
        <button ref={back} onClick={nav.close}>
          <ArrowLeft size={15} />
          回到「{nav.bot ? '我的 Bot' : (nav.session?.title ?? nav.project?.name ?? '工作台')}」
        </button>
      </header>
      {notice}
      <div className="inbox-body">
        <section className="inbox-list" ref={list}>
          <div className="switch">
            <button
              aria-pressed={!done}
              onClick={() => {
                setDone(false)
                select('')
              }}
            >
              待我处理
            </button>
            <button
              aria-pressed={done}
              onClick={() => {
                setDone(true)
                select('')
              }}
            >
              已处理
            </button>
          </div>
          {!current && (recap ? <div className="recap-narrow">{recap}</div> : empty)}
          {items.map((row) => (
            <button
              className="inbox-row"
              key={row.key}
              aria-pressed={row === current}
              onClick={() => {
                opened.current = row.key
                select(row.key)
                setDetail(true)
              }}
            >
              <span>
                <AgentIcon id={row.s.agentId} size={17} /> {agentName(row.s.agentId)}
              </span>
              <strong>{row.s.title}</strong>
              <span>
                {state.projects.find((p) => p.id === row.s.projectId)?.name}
                <small>
                  {'m' in row
                    ? row.m.decision?.value === 'revise'
                      ? '补充要求'
                      : row.m.decision?.request.kind === 'command'
                        ? '命令决定'
                        : row.m.decision
                          ? '方案决定'
                          : '已确认'
                    : row.p.kind === 'question'
                      ? '需要选择'
                      : row.p.kind === 'command'
                        ? '命令许可'
                        : '方案审批'}
                </small>
              </span>
            </button>
          ))}
        </section>
        <section className="inbox-detail">
          <button ref={returnList} className="return-list" onClick={() => setDetail(false)}>
            <ArrowLeft size={15} />
            返回列表
          </button>
          {current && session && project ? (
            <>
              <button
                className="open-origin"
                title={project.path}
                disabled={nav.disabled}
                onClick={() => nav.locate(session)}
              >
                <ProjectIcon id={project.icon ?? project.id} />
                {project.name}
                <ChevronRight size={14} />
                <span>{session.title}</span>
              </button>
              <div className="inbox-content" key={current.key}>
                <h3>
                  <AgentIcon id={session.agentId} size={23} /> {agentName(session.agentId)}
                </h3>
                {'p' in current ? (
                  <>
                    <p>
                      {
                        [...session.messages].reverse().find((m) => m.role === 'agent' && m.text)
                          ?.text
                      }
                    </p>
                    <Question pending={current.p} nav={nav} inbox />
                  </>
                ) : (
                  <>
                    <p>{current.m.answer?.prompt}</p>
                    {current.m.decision && (
                      <p>
                        {current.m.decision.request.kind === 'command'
                          ? current.m.decision.request.cwd +
                            ' · ' +
                            current.m.decision.request.command
                          : '报告 v' +
                            current.m.decision.request.reportVersion +
                            ' · 基线 ' +
                            current.m.decision.request.baseRevision}
                      </p>
                    )}
                    <Receipt message={current.m} />
                  </>
                )}
              </div>
            </>
          ) : (
            (recap ?? empty)
          )}
        </section>
      </div>
    </section>
  )
}
