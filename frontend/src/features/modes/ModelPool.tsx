import { useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Plus,
  ArrowLeft,
  GitBranch,
  Clock3,
  CircleDashed,
  ChevronLeft,
  Repeat2,
  TimerReset,
  Check,
  Info,
  Boxes,
  Minus,
} from 'lucide-react'
import opencode from '@lobehub/icons-static-svg/icons/opencode.svg'
import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg'

import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import qwen from '@lobehub/icons-static-svg/icons/qwen-color.svg'

import type { Dispatch, SetStateAction } from 'react'
import {
  templates,
  stamp,
  extras,
  recentRun,
  type Model,
  type Occupancy,
  type AttemptEvent,
  type Snapshot,
} from './replay'
import { pickModel } from './poolScheduler'
import './batch.css'
import { agent } from '../bot/taskTypeConfig'
const icons = { openai, claude, gemini, deepseek, qwen }
export type PoolSettings = { config: Model[]; limit: number }
type PoolProps = {
  page: string
  setPage: (next: 'bot' | 'center') => void
  settings: [PoolSettings | null, Dispatch<SetStateAction<PoolSettings | null>>]
}
type SettingsProps = PoolSettings & {
  snap: Snapshot
  save: (config: Model[], limit: number) => void
  back: () => void
  worker?: { icon: string; name: string }
}
export default function ModelPool({ page, setPage: go, settings }: PoolProps) {
  const [saved, setSaved] = settings
  const { config, limit } = saved || { config: templates, limit: 4 }
  const [snap] = useState(recentRun)
  const [focus, highlight] = useState('B01-05')
  if (page === 'batch-log')
    return <DecisionLog snap={snap} focus={focus} highlight={highlight} back={() => go('bot')} />
  const back = () => go('center')
  return (
    <SettingsPage
      {...{ config, limit, snap, back }}
      worker={agent('OpenCode')}
      save={(config, limit) => {
        setSaved({ config, limit })
        back()
      }}
    />
  )
}
const mark = (src: string, size = 17) => <img width={size} height={size} src={src} alt="" />
function ModelStatus({ model: m, next }: { model: Occupancy; next: boolean }) {
  const state = !m.enabled
    ? 'disabled'
    : m.remaining
      ? 'wait'
      : m.requests.length >= m.qps
        ? 'capped'
        : m.active >= m.maxActive
          ? 'full'
          : next
            ? 'next'
            : 'free'
  return (
    <span className={'b-health b-' + state}>
      {state === 'wait' ? (
        <TimerReset size={13} />
      ) : state === 'next' ? (
        <Repeat2 size={14} />
      ) : (
        <i />
      )}
      {
        {
          wait: '冷却 ' + m.remaining + ' 秒',
          capped: '暂时限流',
          full: '已满',
          free: '可用',
          disabled: '已关闭',
          next: '下次优先',
        }[state]
      }
    </span>
  )
}
function Stepper({
  value,
  change,
  max = 10,
  label,
}: {
  value: number
  change: (n: number) => void
  max?: number
  label: string
}) {
  return (
    <div className="b-step">
      <button onClick={() => change(value - 1)} disabled={value < 2} aria-label={'减少' + label}>
        <Minus size={13} />
      </button>
      <span>{value}</span>
      <button onClick={() => change(value + 1)} disabled={value >= max} aria-label={'增加' + label}>
        <Plus size={13} />
      </button>
    </div>
  )
}
function withOccupancy(config: Model[], models: Occupancy[]): Occupancy[] {
  const current = new Map(models.map((m) => [m.id, m]))
  return config.map((m) => ({
    active: 0,
    remaining: 0,
    requests: [],
    cooldownUntil: 0,
    ...current.get(m.id),
    ...m,
  }))
}
function SettingsPage({ config, limit, snap, save, back, worker }: SettingsProps) {
  const [draft, edit] = useState(config)
  const [workers, setWorkers] = useState(limit)
  const [adding, open] = useState(false)
  const options = [...templates, ...extras].filter((item) => !config.some((m) => m.id === item.id))
  const pool = withOccupancy(draft, snap.models)
  const { index } = pickModel(pool, snap.cursor, (snap.now ?? 138) * 1000)
  const enabled = draft.filter((m) => m.enabled).length
  function toggle(id: string) {
    edit(draft.map((m) => (id === m.id ? { ...m, enabled: !m.enabled } : m)))
  }
  return (
    <>
      <div className="topbar b-top">
        <button onClick={back}>Agent 中心</button>
        <ChevronRight size={14} />
        {worker && mark(worker.icon, 19)}
        <strong>{worker?.name || '多个子 Agent'}</strong>
        <ChevronRight size={14} />
        <strong>模型池</strong>
        <div className="push" />
        <button className="b-sub" onClick={back}>
          取消
        </button>
        <button disabled={!enabled} className="primary" onClick={() => save(draft, workers)}>
          保存设置
        </button>
      </div>
      <main className="b-settings">
        <header className="b-pool-head">
          <span>
            <Repeat2 size={26} />
          </span>
          <div>
            <h1>自动轮询</h1>
            <p>优先使用占用会话最少的模型，会话数相同时轮流分配。</p>
          </div>
        </header>
        <div className="b-setting-heading">
          <h2>参与轮询的模型</h2>
          <em>{enabled}</em>
          <div className="push" />
          {!!options.length && (
            <div
              className="b-picker"
              onKeyDown={(e) => {
                if (e.key === 'Escape') open(false)
              }}
            >
              <button aria-expanded={adding} onClick={() => open(!adding)}>
                <Plus size={16} />
                添加模型
              </button>
              {adding && (
                <>
                  <div className="b-dismiss" onClick={() => open(false)} />
                  <div className="b-options">
                    {options.map((m) => {
                      const found = draft.some((item) => item.id === m.id)
                      return (
                        <button
                          key={m.id}
                          aria-pressed={found}
                          onClick={() =>
                            edit(found ? draft.filter((item) => item.id !== m.id) : [...draft, m])
                          }
                        >
                          {mark(icons[m.icon], 19)}
                          {m.name}
                          <div className="push" />
                          {found && <Check size={15} />}
                        </button>
                      )
                    })}
                    <button className="b-finish" onClick={() => open(false)}>
                      完成
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
        <div className="b-set-card">
          {pool.map((m, i) => (
            <div key={m.id} className={'b-entry' + (!m.enabled ? ' muted' : '')}>
              <div className="b-model-label">
                <div className={'b-tile tile-' + m.id}>{mark(icons[m.icon], 23)}</div>
                <div>
                  <strong>{m.name}</strong>
                  <small>{m.vendor}</small>
                </div>
              </div>
              <span className="b-occupied">{m.active} 个会话</span>
              <ModelStatus model={m} next={i === index} />
              <button
                className={'b-toggle ' + (m.enabled ? 'on' : '')}
                onClick={() => toggle(m.id)}
                aria-label={m.name}
                role="switch"
                aria-checked={m.enabled}
              >
                <i />
              </button>
            </div>
          ))}
        </div>
        <div className="b-set-foot" aria-live="polite">
          <Info size={15} />
          {!enabled
            ? '请至少启用一个模型。'
            : index < 0
              ? '暂时没有可用模型，新任务将自动排队。'
              : '自动跳过已满或限流的模型，分配结果以任务启动时为准。'}
        </div>
        <div className="b-set-card b-rule">
          <span className="b-rule-icon">
            <Boxes size={19} />
          </span>
          <div>
            <strong>同时处理的任务数</strong>
            <small>超出的任务自动排队，正在运行的任务不受影响。</small>
          </div>
          <div className="push" />
          <Stepper label="并发 Agent 数量" value={workers} change={setWorkers} max={8} />
        </div>
      </main>
    </>
  )
}
function Attempt({
  attempt: a,
  model: m,
  order,
}: {
  attempt: AttemptEvent
  model: Model
  order: number
}) {
  const ok = a.reason === 'ready'
  const descriptions: Partial<Record<AttemptEvent['reason'], string[]>> = {
    '429': ['收到 429', '首个请求被限流，暂停分配 30 秒。'],
    qps: ['暂时限流', '请求频率已达上限，自动尝试下一个模型。'],
    load: ['会话较多', '已有 ' + a.active + ' 个会话，优先选择占用更少的模型。'],
    busy: ['已满', '已有 ' + a.active + ' 个会话，没有空闲名额。'],
    cooldown: ['冷却中', '距恢复派单还有 ' + a.remaining + ' 秒，继续轮询下一个模型。'],
    disabled: ['已关闭', '此模型未启用。'],
    ready: ['已分配', '分配前有 ' + a.active + ' 个会话，是当前占用最少的可用模型。'],
  }
  const [label, detail] = descriptions[a.reason] || [
    '共享额度不足',
    '同组模型正在等待共享额度恢复。',
  ]
  return (
    <div className={'b-attempt ' + (ok ? 'accepted' : '')}>
      <i>{ok ? <Check size={14} /> : order + 1}</i>
      <div>
        <div className="b-attempt-head">
          {mark(icons[m.icon], 22)}
          <strong>{m.name}</strong>
          <span>{label}</span>
        </div>
        <p>{detail}</p>
      </div>
    </div>
  )
}
function DecisionLog({
  snap,
  focus,
  highlight,
  back,
}: {
  snap: Snapshot
  focus: string
  highlight: (id: string) => void
  back: () => void
}) {
  const { decisions, models } = snap
  const r = decisions.find((d) => d.sessionId === focus) ?? decisions[0]
  if (!r)
    return (
      <div className="topbar">
        <button onClick={back}>
          <ChevronLeft size={17} />
          返回问题单
        </button>
      </div>
    )
  return (
    <>
      <div className="topbar b-top">
        <button onClick={back}>我的 Bot</button>
        <ChevronRight size={14} />
        <button onClick={back}>小汐</button>
        <ChevronRight size={14} />
        <strong>调度记录</strong>
        <div className="push" />
        <button className="b-sub" onClick={back}>
          <ArrowLeft size={16} />
          返回会话
        </button>
      </div>
      <main className="b-log">
        <section className="b-records">
          <div className="b-log-head">
            <h2>派发记录</h2>
            <em>{decisions.length}</em>
            <div className="push" />
            <span>最近优先</span>
            <ChevronDown size={13} />
          </div>
          <div className="b-record-list">
            {decisions.map((d) => (
              <button
                key={d.sessionId}
                className={'b-record ' + (r.sessionId === d.sessionId ? 'current' : '')}
                onClick={() => highlight(d.sessionId)}
              >
                <div className="b-idrow">
                  <b>{d.id}</b>
                  <div className="push" />
                  <time>{stamp(d.start)}</time>
                </div>
                <strong>{d.title}</strong>
                <div className="b-log-when">
                  {mark(icons[models[d.model].icon], 16)}
                  {models[d.model].name}
                  {d.attempts.length > 1 && (
                    <span>
                      <Repeat2 size={13} />
                      跳过 {d.attempts.length - 1} 个模型
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>
        <div className="b-detail">
          <div className="b-log-title">
            <span className={'b-pri b-p' + r.priority}>P{r.priority}</span>
            {r.id}
            <div className="push" />
            <Status s={r.state} />
          </div>
          <h1>{r.title}</h1>
          <div className="b-caption">
            <Clock3 size={15} />
            {stamp(r.start)}
            <i />
            {mark(opencode, 16)}OpenCode
            <i />
            <Repeat2 size={16} />
            自动轮询
          </div>
          <div className="b-card-title">
            <h2>轮询过程</h2>
            <div className="push" />
            <span>派单时的模型状态</span>
          </div>
          <div className="b-attempts">
            {r.attempts.map((a, i) => (
              <Attempt key={i} attempt={a} order={i} model={models[a.index]} />
            ))}
          </div>
          <div className="b-success">
            <div className="b-branchmark">
              <GitBranch size={21} />
            </div>
            <div>
              <strong>
                {r.sessionId} · {models[r.model].name}
              </strong>
              <p>{r.branch || r.id}</p>
            </div>
            <div className="push" />
            <span>独立工作区</span>
          </div>
        </div>
      </main>
    </>
  )
}
const filters = [
  ['all', '全部'],
  ['running', '执行中'],
  ['queued', '排队中'],
  ['done', '已完成'],
]
function Status({ s }: { s: string }) {
  return (
    <span className={'b-status b-' + s}>
      {s === 'done' ? (
        <CircleCheck size={15} />
      ) : s === 'queued' ? (
        <CircleDashed size={15} />
      ) : (
        <i className="spin" />
      )}
      {filters.find((f) => f[0] === s)?.[1]}
    </span>
  )
}
