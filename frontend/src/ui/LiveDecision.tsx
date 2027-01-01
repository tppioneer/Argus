import { confirmLocation } from './useAttention.js'
import { accessSummary } from './SessionAccess.js'
import { useEffect, useId, useState } from 'react'
import { CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react'
import type { LiveDecision, LiveSession } from '../client/live.js'
import { Dialog } from './Controls.js'
import './live-decisions.css'
import { DecisionTabs } from './DecisionTabs.js'
import { ArrowLeft, Inbox } from 'lucide-react'

export type Choice = { option?: number; text?: string }
export type Choices = Record<string, Record<string, Choice>>
export type DecisionProps = {
  d: LiveDecision
  value: Record<string, Choice>
  edit: (key: string, c: Choice) => void
  busy: boolean
  submit: (d: LiveDecision, answers: Record<string, string>) => void
  later?: () => void
}
const recommended = /\s*[(（](Recommended|推荐)[)）]$/i

export function LiveDecisionCard({ d, value, edit, busy, submit, later }: DecisionProps) {
  const group = useId()
  const [fold, setFold] = useState(false)
  const [postponed, defer] = useState(false)
  if (d.Kind === 'project') {
    const options = d.Questions[0]?.Options ?? []
    const picked = options.filter((o) => value[o.Description]?.option !== 0)
    return (
      <section className="live-approval">
        <b>仅允许以下任务在本项目只读分析</b>
        {options.map((o) => (
          <label key={o.Description}>
            <input
              type="checkbox"
              checked={value[o.Description]?.option !== 0}
              onChange={(e) => edit(o.Description, { option: e.target.checked ? 1 : 0 })}
            />{' '}
            {o.Label}
          </label>
        ))}
        <div className="decision-buttons">
          {later && <button onClick={later}>稍后处理</button>}
          <button
            className="primary"
            disabled={busy || !picked.length}
            onClick={() =>
              submit(d, Object.fromEntries(picked.map((o) => [o.Description, 'read'])))
            }
          >
            开始 {picked.length} 项只读分析
          </button>
        </div>
      </section>
    )
  }
  if (d.Permission && !later && !postponed) {
    return (
      <Dialog title="Agent 请求授权" close={() => defer(true)} busy={busy}>
        <LiveDecisionCard
          key={d.ID}
          {...{ d, value, edit, busy, submit }}
          later={() => defer(true)}
        />
      </Dialog>
    )
  }
  const answers = Object.fromEntries(
    d.Questions.map((q) => {
      const c = value[q.ID]
      const option = (q.Options ?? [])[c?.option ?? -1]
      return [q.ID, option?.Label ?? c?.text?.trim() ?? '']
    }),
  )
  const complete = Object.values(answers).every(Boolean)
  return (
    <section className="question live-question" data-request={d.ID} aria-label="当前问题">
      {d.Permission && (
        <div className="native-permission">
          <b>{d.Origin}</b>
          {d.Access && <small>{accessSummary(d.Access)}</small>}
          <pre>{d.Questions[0]?.Header}</pre>
          {!later && <button onClick={() => defer(false)}>查看授权</button>}
        </div>
      )}
      <button className="question-head" aria-expanded={!fold} onClick={() => setFold(!fold)}>
        <i />
        <b>
          {d.Questions.length === 1
            ? d.Questions[0]?.Question
            : '还有 ' + d.Questions.length + ' 个问题需要确认'}
        </b>
        {fold ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
      </button>
      {!fold && (
        <>
          <div className="live-options">
            {d.Questions.map((q) => {
              const c = value[q.ID] ?? {}
              const options = q.Options ?? []
              return (
                <div key={q.ID} role="radiogroup" aria-label={q.Question}>
                  {d.Questions.length > 1 && <strong>{q.Question}</strong>}
                  {options.map((o, i) => (
                    <label key={i} title={o.Description}>
                      <input
                        type="radio"
                        name={group + q.ID}
                        checked={c.option === i}
                        disabled={busy}
                        onChange={() => edit(q.ID, { ...c, option: i })}
                      />
                      <span>
                        {o.Label.replace(recommended, '')}
                        {recommended.test(o.Label) && <small>推荐</small>}
                        {later && <em>{o.Description}</em>}
                      </span>
                    </label>
                  ))}
                  {(q.IsOther || !options.length) && (
                    <label>
                      {options.length > 0 && (
                        <input
                          aria-label="其他"
                          type="radio"
                          checked={c.option === -1}
                          name={group + q.ID}
                          disabled={busy}
                          onChange={() => edit(q.ID, { ...c, option: -1 })}
                        />
                      )}
                      <input
                        type="text"
                        disabled={busy}
                        value={c.text ?? ''}
                        aria-label={q.Header + '自定义答案'}
                        placeholder="其他，输入你的想法…"
                        onFocus={() => edit(q.ID, { ...c, option: -1 })}
                        onChange={(e) => edit(q.ID, { option: -1, text: e.target.value })}
                      />
                    </label>
                  )}
                </div>
              )
            })}
          </div>
          <div className="decision-buttons">
            {later ? (
              <button className="secondary" onClick={later}>
                稍后处理
              </button>
            ) : (
              <span>{d.Blocking ? '仅用于本会话' : '可继续对话'}</span>
            )}
            <button
              className="primary"
              disabled={!complete || busy}
              onClick={() => submit(d, answers)}
            >
              {later ? '确认并继续' : '确认选择'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}
export function AnswerReceipt({ d }: { d: LiveDecision }) {
  const [show, toggle] = useState(false)
  return (
    <section className="live-receipt">
      <div>
        <CheckCircle2 size={16} />
        <span>
          {d.Permission && d.Questions[0]?.Question + ' · '}
          {d.Questions.map((q) => d.Answers?.[q.ID]?.replace(recommended, '')).join(' · ')}
        </span>
        <small>
          {d.State === 'delivered' ? '已确认' : d.State === 'submitted' ? '正在回送' : '送达待核对'}
        </small>
        <button className="secondary" onClick={() => toggle(!show)}>
          {show ? '收起' : d.Permission ? '授权详情' : '查看答复'}
        </button>
      </div>
      {show && (
        <div className="answer-history">
          {d.Permission && (
            <div className="access-source">
              {[d.Origin, accessSummary(d.Access)].filter(Boolean).join(' · ')}
            </div>
          )}
          {d.Questions.map((q) => {
            const answer = d.Answers?.[q.ID]
            const scope = d.Permission && q.Options?.find((o) => o.Label === answer)?.Description
            return (
              <div key={q.ID}>
                {q.Question}
                {d.Permission && (
                  <pre className="access-evidence">{q.Header || '此记录未提供请求详情'}</pre>
                )}
                <p>{[answer, scope].filter(Boolean).join(' · ')}</p>
              </div>
            )
          })}
          {!d.Permission && <small>本次已作答。如需更正，请在对话中请求 Codex 再次提问。</small>}
        </div>
      )}
    </section>
  )
}

export function DecisionInbox({
  initial,
  list,
  pick,
  origin,
  sessions = [],
  close,
  render,
  error,
  busy,
}: {
  pick?: (pid: string, id: string) => void
  origin?: string
  sessions?: LiveSession[]
  initial?: string
  list: Pick<LiveSession, 'Title' | 'Decisions' | 'Directory'>[]
  close: () => void
  render: (d: LiveDecision, later: () => void) => React.ReactNode
  error: string
  busy: boolean
}) {
  const [active, select] = useState(initial || '')
  useEffect(() => {
    select(initial || '')
  }, [initial])

  const [done, history] = useState(false)
  const [detail, expand] = useState(true)
  const [overview, monitor] = useState(false)
  useEffect(() => {
    if (!pick) return
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy && !e.defaultPrevented) close()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [pick, busy, close])
  const rows = list.flatMap((s) =>
    (s.Decisions ?? []).filter((d) => (d.State !== 'pending') === done).map((d) => ({ s, d })),
  )
  const item = rows.find(({ d }) => d.ID === active) ?? rows[0]
  useEffect(() => {
    confirmLocation(initial, item?.d.ID)
  })
  const owner = sessions.find((s) => s.ID === item?.d.SessionID)
  const running = sessions.filter((s) => s.ExecutionID || s.Queue?.length)
  const body = (
    <section
      className={'inbox-view decision-page ' + (detail && (item || overview) ? 'detail' : '')}
      aria-label="待处理中心"
    >
      {pick && (
        <header className="toolbar">
          待处理
          <button disabled={busy} onClick={close}>
            <ArrowLeft size={15} />
            回到「{origin}」
          </button>
        </header>
      )}
      {error && (
        <div className="live-alert" role="alert">
          {error}
        </div>
      )}
      <div className="inbox-body">
        <section className="inbox-list">
          <DecisionTabs
            done={done}
            change={(v) => {
              history(v)
              select('')
              expand(false)
              monitor(false)
            }}
          />
          {rows.map(({ s, d }) => (
            <button
              key={d.ID}
              className="inbox-row"
              aria-pressed={!overview && item?.d.ID === d.ID}
              onClick={() => {
                select(d.ID)
                expand(true)
                monitor(false)
              }}
            >
              <span>
                {s.Directory.split(/[\\/]/).pop()}
                <small>
                  {d.Permission
                    ? '原生授权'
                    : d.Kind === 'plan'
                      ? '修改方案'
                      : d.Kind === 'command'
                        ? '命令许可'
                        : '提问'}
                </small>
              </span>
              <strong>
                {d.Kind === 'plan'
                  ? '核对修改方案'
                  : d.Kind === 'command'
                    ? '请求执行测试命令'
                    : d.Questions[0]?.Question}
              </strong>
              <span>{s.Title}</span>
            </button>
          ))}
          {!item && (
            <div className="empty">
              <Inbox size={24} />
              {done ? '暂无已处理事项' : '暂无待处理事项'}
            </div>
          )}
          {pick && (
            <button
              className="secondary monitor"
              aria-pressed={overview}
              onClick={() => {
                monitor(true)
                expand(true)
              }}
            >
              后台任务 · {running.length}
            </button>
          )}
        </section>
        <section className="inbox-detail">
          <button className="return-list" onClick={() => expand(false)}>
            <ArrowLeft size={14} />
            返回列表
          </button>
          <div className="inbox-content">
            {overview ? (
              <>
                <h3>后台任务</h3>
                {!running.length && <p>目前没有正在运行的任务</p>}
                {running.map((s) => (
                  <button
                    className="open-origin"
                    key={s.ID}
                    onClick={() => pick?.(s.ProjectID, s.ID)}
                  >
                    <span>{s.Title}</span>
                    {s.Decisions?.some((d) => d.State === 'pending')
                      ? '等待处理'
                      : s.Paused
                        ? '已暂停'
                        : s.ExecutionID
                          ? '进行中'
                          : '排队中'}{' '}
                    · 排队 {s.Queue?.length || 0}
                  </button>
                ))}
              </>
            ) : item ? (
              <>
                <h3>
                  {item.s.Directory.split(/[\\/]/).pop()}　/　{item.s.Title}
                </h3>
                {done ? <AnswerReceipt d={item.d} /> : render(item.d, close)}
                {owner && (
                  <button
                    className="open-origin"
                    disabled={busy}
                    onClick={() => pick?.(owner.ProjectID, owner.ID)}
                  >
                    打开原会话<span>{owner.Title}</span>
                  </button>
                )}
              </>
            ) : (
              <p>在左侧查看后台任务</p>
            )}
          </div>
        </section>
      </div>
    </section>
  )
  return pick ? (
    body
  ) : (
    <Dialog title="待处理" close={close} busy={busy}>
      {body}
    </Dialog>
  )
}
