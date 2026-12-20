import { ProposalCard, PermissionCard } from './Decision.js'
import { CircleCheck, MessageCircleQuestion } from 'lucide-react'
import type { Message, Pending } from '../contracts/argus.js'
import { requestKey, type Navigation } from './useNavigation.js'

export function Receipt({ message }: { message: Message }) {
  return (
    <div className="answered" title={message.answer?.prompt}>
      <CircleCheck size={16} />
      {message.text}
      <small>
        {message.decision
          ? {
              revise: '已要求调整',
              approve: '已批准',
              reject: '已拒绝',
              allowOnce: '仅本次',
              deny: '已拒绝',
            }[message.decision.value]
          : '已确认'}
      </small>
    </div>
  )
}

export function Question({
  pending: p,
  nav,
  inbox = false,
}: {
  pending: Pending
  nav: Navigation
  inbox?: boolean
}) {
  if (p.kind === 'proposal')
    return <ProposalCard key={requestKey(p)} request={p} nav={nav} inbox={inbox} />
  if (p.kind === 'command')
    return (
      <PermissionCard
        key={JSON.stringify([requestKey(p), p.command, p.cwd])}
        request={p}
        nav={nav}
        inbox={inbox}
      />
    )
  const id = requestKey(p)
  const choice = nav.choices[id]
  const locked = nav.disabled || !nav.connected || !nav.online
  return (
    <section className="question">
      {inbox && (
        <div className="question-caption">
          <MessageCircleQuestion size={16} />
          等待你选择
        </div>
      )}
      <strong>{p.prompt}</strong>
      <div role="radiogroup" aria-label={p.prompt}>
        {p.options.map((option) => (
          <label key={option.id}>
            <input
              type="radio"
              name={(inbox ? 'inbox' : 'chat') + id}
              disabled={locked}
              checked={choice === option.id}
              onChange={() => nav.chooseOption(p, option.id)}
            />
            {option.label}
            {option.id === p.recommendedId && <small>推荐</small>}
          </label>
        ))}
      </div>
      <footer>
        {inbox ? (
          <button disabled={nav.busy} onClick={nav.close}>
            稍后处理
          </button>
        ) : (
          <span>
            <i />
            等待你的选择
          </span>
        )}
        <button className="confirm" disabled={locked || !choice} onClick={() => nav.answer(p)}>
          {inbox ? '确认并继续' : '确认选择'}
        </button>
      </footer>
    </section>
  )
}
