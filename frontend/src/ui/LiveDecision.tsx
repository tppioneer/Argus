import { useId, useState } from 'react'
import { CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react'
import type { LiveDecision, LiveSession } from '../client/live.js'
import { Dialog } from './Controls.js'
import './live-decisions.css'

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
          {d.Questions.map((q) => d.Answers?.[q.ID]?.replace(recommended, '')).join(' · ')}
        </span>
        <small>
          {d.State === 'delivered' ? '已确认' : d.State === 'submitted' ? '正在回送' : '送达待核对'}
        </small>
        <button className="secondary" onClick={() => toggle(!show)}>
          {show ? '收起' : '重新选择'}
        </button>
      </div>
      {show && (
        <div className="answer-history">
          {d.Questions.map((q) => (
            <div key={q.ID}>
              {q.Question}
              <p>{d.Answers?.[q.ID]}</p>
            </div>
          ))}
          <small>本次已作答。如需更正，请在对话中请求 Codex 再次提问。</small>
        </div>
      )}
    </section>
  )
}

export function DecisionInbox({
  list,
  close,
  render,
  error,
  busy,
}: {
  list: Pick<LiveSession, 'Title' | 'Decisions' | 'Directory'>[]
  close: () => void
  render: (d: LiveDecision, later: () => void) => React.ReactNode
  error: string
  busy: boolean
}) {
  const [active, select] = useState('')
  const rows = list.flatMap((s) =>
    (s.Decisions ?? []).filter((d) => d.State === 'pending').map((d) => ({ d, s })),
  )
  const item = rows.find(({ d }) => d.ID === active) ?? rows[0]
  return (
    <Dialog title="待处理" close={close} busy={busy}>
      {error && (
        <div className="live-alert" role="alert">
          {error}
        </div>
      )}
      {!item ? (
        <p>目前没有待处理的请求</p>
      ) : (
        <div className="live-inbox">
          <div>
            {rows.map(({ s, d }) => (
              <button
                className={item.d.ID === d.ID ? 'active' : ''}
                key={d.ID}
                onClick={() => select(d.ID)}
              >
                <small>{s.Title}</small>
                {d.Kind === 'plan'
                  ? '核对修改方案'
                  : d.Kind === 'command'
                    ? '请求执行测试命令'
                    : d.Questions[0]?.Question}
              </button>
            ))}
          </div>
          <div>
            <small title={item.s.Directory}>
              {item.s.Directory.split(/[\\/]/).pop()}　/　{item.s.Title}
            </small>
            {render(item.d, close)}
          </div>
        </div>
      )}
    </Dialog>
  )
}
