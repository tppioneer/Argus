import { useState } from 'react'
import {
  Building2,
  Check,
  ChevronRight,
  LockKeyhole,
  Repeat2,
  ShieldCheck,
  ShieldHalf,
} from 'lucide-react'
import { agents, description, zone } from './fixtures'
import { eligible, evaluate, pick, type Policy, type Scope } from './policy'

export function AgentIcon({ index = 0 }: { index?: number }) {
  return index ? (
    <img width="17" height="17" src={agents[index].icon} alt="" />
  ) : (
    <span className="gr-company">
      <Building2 size={13} />
    </span>
  )
}

export function Picker({
  scope,
  policy,
  agent,
  fixed,
  select,
  details,
  busy,
}: {
  busy: boolean
  scope: Scope
  policy: Policy
  agent: number
  fixed: string
  select: (i: number, id: string) => void
  details: () => void
}) {
  const [focus, setFocus] = useState(() =>
    agents[agent].routes.some((r) => eligible(scope, policy, r)) ? agent : 0,
  )
  const decision = evaluate(scope, policy)
  const allowed = decision === 'allowed'
  const list = agents[focus].routes.map((r) => ({
    ...r,
    available: r.available && (!busy || r.zone !== 'internal'),
  }))
  const choice = pick(scope, policy, list)
  const selected = focus === agent
  const auto = selected && !fixed
  return (
    <div className="gr-menu gr-models" role="group" aria-label="可用模型">
      <div className="gr-agents">
        <div className="gr-caption">已接入的 Agent</div>
        {agents.map((a, i) => {
          const ok = a.routes.some((r) => eligible(scope, policy, r))
          return (
            <button
              key={a.name}
              disabled={!ok}
              className={focus === i ? 'gr-on' : ''}
              title={ok ? a.name : '这个 Agent 只接入了外部模型'}
              onFocus={() => setFocus(i)}
              onClick={() => setFocus(i)}
            >
              <AgentIcon index={i} />
              {a.name}
              <span className="gr-fill" />
              {ok ? <ChevronRight size={14} /> : <LockKeyhole size={13} />}
            </button>
          )
        })}
      </div>
      <div className="gr-choices">
        <div className="gr-caption">{agents[focus].name} 的模型</div>
        <button
          className={'gr-auto ' + (auto ? 'gr-on' : '')}
          aria-pressed={auto}
          onClick={() => select(focus, '')}
        >
          <Repeat2 size={17} /> 自动轮询{' '}
          <small>{allowed ? '按会话占用数分配' : '仅在内部模型中分配'}</small>
          {auto && <Check className="gr-end" size={16} />}
        </button>
        {list.map((r) => {
          const ok = eligible(scope, policy, r)
          const chosen = selected && fixed === r.id && ok
          return (
            <button
              className={'gr-choice ' + (chosen ? 'gr-on' : '')}
              key={r.id}
              aria-label={r.name}
              aria-pressed={chosen}
              disabled={!ok}
              onClick={() => select(focus, r.id)}
            >
              <span
                title={
                  r.zone === 'internal' ? '企业内部部署，由组织核验' : '经外部服务处理，由组织核验'
                }
                className={'gr-kind ' + r.zone}
              >
                {zone(r)}
              </span>
              {r.name}
              {auto && choice === r && <span className="gr-next">预计使用</span>}
              <span className="gr-fill" />
              {chosen && <Check size={15} />}
              {!ok ? (
                <small>
                  <LockKeyhole size={13} />
                  已限制
                </small>
              ) : !r.available ? (
                <small>已满</small>
              ) : r.active ? (
                <small>{r.active} 个会话</small>
              ) : (
                <small className="gr-idle">空闲</small>
              )}
            </button>
          )
        })}
      </div>
      <button onClick={details} className="gr-explain">
        {allowed ? <ShieldCheck size={16} /> : <ShieldHalf size={16} />}
        {description(scope, policy)}
        <span className="gr-fill" />{' '}
        <b>
          查看规则 <ChevronRight size={14} />
        </b>
      </button>
    </div>
  )
}
