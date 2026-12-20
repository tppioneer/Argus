import { enterToSend } from '../../components/chat/enterToSend'
import { useState } from 'react'
import {
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Clock3,
  Folder,
  History,
  LockKeyhole,
  Paperclip,
  Repeat2,
  ShieldCheck,
} from 'lucide-react'
import { ProjectIcon } from '../../components/shell/kit'
import robot from '../../assets/brand/argusBot.svg'
import ScopeFocus from '../modes/ScopeFocus'
import { assignments, display, repos, sources, zone } from './fixtures'
import { AgentIcon } from './Picker'
import { combine, evaluate, pick, type Policy } from './policy'

// Only verified, independent sources are eligible for the per-task evaluation.
// The host does not forward its own messages or the other tasks' results.
const tasks = [
  {
    p: 0,
    id: 2026031871,
    title: '返回登录页后筛选条件丢失',
    sources: [0],
    detail: '只读取 Orbit Web 的问题单和代码，独立会话不继承主控对话。',
  },
  {
    p: 1,
    id: 2026031872,
    title: '登录超时后令牌未失效',
    sources: [1],
    detail: 'Nova API 未列入白名单。此会话的分析、续改和重试都只用内部模型。',
  },
  {
    p: 0,
    id: 2026031873,
    title: '登录失败的提示文案不准确',
    sources: [0, 1],
    detail:
      '目标项目是 Orbit Web，附件「登录超时分析.md」来自 Nova API。两个仓库的内容必须一起判断。',
  },
]
export function Batch({ policy, details }: { policy: Policy; details: () => void }) {
  const [expanded, expand] = useState<number | null>(null)
  const [busy, change] = useState(true)
  const [draft, edit] = useState('')
  const [notes, append] = useState<string[]>([])
  const mixed = combine(...tasks.map((t) => sources(t.sources)))
  const host = pick(
    mixed,
    policy,
    assignments.filter((r) => r.zone === 'internal'),
  )
  const rows = tasks.map((t, i) => {
    const seen = sources(t.sources)
    const candidates = assignments.map((a) => ({
      ...a,
      available: !(i === 2 && busy && a.zone === 'internal'),
    }))
    return {
      ...t,
      allowed: evaluate(seen, policy) === 'allowed',
      model: pick(seen, policy, candidates),
    }
  })
  const running = rows.filter((r) => r.model).length
  const canSubmit = !!draft.trim() && host?.zone === 'internal'
  function submit() {
    if (!canSubmit) return
    append([...notes, draft.trim()])
    edit('')
  }
  return (
    <>
      <div className="gr-btop gr-row">
        <img src={robot} width="34" alt="" />
        <strong>小汐</strong>
        <ChevronDown size={15} />
        <i />
        主控 <AgentIcon /> 企业 Agent <span>·</span> {display(host)}
        <span className="gr-fill" />
        <ScopeFocus />
        <i />
        <span className="gr-row">
          <History size={16} />
          历史任务
        </span>
      </div>
      <main className="gr-log">
        <div className="gr-outgoing">分别分析这 3 张 DTS 单，先给我方案，暂时不要改代码。</div>
        <section className="gr-batch">
          <div className="gr-row gr-by">
            <img src={robot} alt="" width="32" />
            <b>小汐</b>
            <time>10:26</time>
          </div>
          <div className="gr-body">
            <p>
              已拆成 3 个独立会话。{running} 个正在分析
              {running < 3 ? '，另 1 个等待内部模型空闲' : ''}。
            </p>
            <div className="gr-tasks">
              <header className="gr-row">
                <strong>任务分发</strong>
                <span>3 项</span>
                <span className="gr-fill" />
                <button onClick={details}>
                  <ShieldCheck size={15} /> 主控与汇总仅用内部模型 <ChevronRight size={14} />
                </button>
              </header>
              {rows.map((t, i) => (
                <div className="gr-task" key={t.id}>
                  <button
                    className="gr-tline"
                    onClick={() => expand(expanded === i ? null : i)}
                    aria-expanded={expanded === i}
                  >
                    <span className="gr-name">
                      <b>{t.title}</b>
                      <small>
                        <ProjectIcon icon={t.p} />
                        {repos[t.p].name}
                        <em>·</em>DTS {t.id}
                      </small>
                    </span>
                    <span className="gr-route">
                      <b>
                        {t.model ? (
                          <>
                            <span className={'gr-kind ' + t.model.zone}>{zone(t.model)}</span>
                            {display(t.model)}
                          </>
                        ) : (
                          <>
                            <LockKeyhole size={14} />
                            仅内部模型
                          </>
                        )}
                      </b>
                      <small>
                        {t.sources.length > 1
                          ? '含 Nova API 附件'
                          : t.allowed
                            ? '仓库在白名单内'
                            : '敏感仓库'}
                      </small>
                    </span>
                    <span className={'gr-state ' + (!t.model ? 'waiting' : '')}>
                      {t.model ? (
                        <>
                          <i />
                          分析中
                        </>
                      ) : (
                        <>
                          <Clock3 size={14} />
                          排队中
                        </>
                      )}
                    </span>
                    {expanded === i ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  </button>
                  {expanded === i && <div className="gr-note">{t.detail}</div>}
                </div>
              ))}
              {busy && (
                <div className="gr-wait gr-row">
                  <Clock3 size={15} />
                  内部模型已满。第 3 项将自动重试，不会切换到外部模型。
                </div>
              )}
            </div>
            <button className="gr-sim" onClick={() => change(!busy)}>
              <Repeat2 size={14} />
              {busy ? '演示内部模型恢复空闲' : '演示内部模型满载'}
            </button>
            {notes.map((n, i) => (
              <div className="gr-outgoing" key={i}>
                {n}
              </div>
            ))}
          </div>
        </section>
      </main>
      <div className="gr-bcompose dr-input">
        <textarea
          onKeyDown={(event) => enterToSend(event, submit)}
          aria-label="追加要求"
          value={draft}
          onChange={(e) => edit(e.target.value)}
          placeholder="继续对话，或追加任务…"
        />
        <div className="gr-row gr-btools">
          <Paperclip size={17} />
          <i />
          <Folder size={16} /> 项目 <span>可选</span>
          <ChevronDown size={14} />
          <i />子 Agent <AgentIcon /> 企业 Agent <ChevronDown size={14} />
          <span className="gr-fill" />
          <button onClick={details}>
            <LockKeyhole size={14} />
            仅内部汇总
          </button>
          <button className="dr-send" aria-label="追加" onClick={submit} disabled={!canSubmit}>
            <ArrowUp size={18} />
          </button>
        </div>
      </div>
    </>
  )
}
