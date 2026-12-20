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
  X,
  Minus,
} from 'lucide-react'
import opencode from '@lobehub/icons-static-svg/icons/opencode.svg'
import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import gemini from '@lobehub/icons-static-svg/icons/gemini-color.svg'

import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import qwen from '@lobehub/icons-static-svg/icons/qwen-color.svg'

import { Toggle } from '../../components/ui/Controls'
import type { PoolSettings } from './poolPreferences'
export type { PoolSettings } from './poolPreferences'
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
import './poolPreview.css'
const icons = { openai, claude, gemini, deepseek, qwen }

export default function ModelPoolLog({ back }: { back: () => void }) {
  const [snap] = useState(recentRun)
  const [focus, highlight] = useState('B01-05')
  return <DecisionLog snap={snap} focus={focus} highlight={highlight} back={back} />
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
    <span className={'ap-pool-health ap-pool-' + state}>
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
    <div className="ap-pool-step">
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

type PoolEditorProps = { value: PoolSettings; onChange: (value: PoolSettings) => void }
export function PoolEditor({ value, onChange }: PoolEditorProps) {
  const { config, limit } = value
  const [snap] = useState(recentRun)
  const [adding, setAdding] = useState(false)
  const options = [...templates, ...extras].filter(
    (candidate) => !config.some((m) => m.id === candidate.id),
  )
  const pool = withOccupancy(config, snap.models)
  const { index } = pickModel(pool, snap.cursor, snap.now * 1000)
  const enabled = config.filter((m) => m.enabled).length
  function toggle(id: string, checked: boolean) {
    const next = config.map((m) => (m.id === id ? { ...m, enabled: checked } : m))
    if (next.some((m) => m.enabled)) onChange({ ...value, config: next })
  }
  function add(item: Model) {
    onChange({ ...value, config: [...config, { ...item }] })
    setAdding(false)
  }
  return (
    <div
      className="ap-pool b-settings"
      onKeyDown={(e) => {
        if (adding && e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          setAdding(false)
        }
      }}
    >
      <div className="ap-pool-heading">
        <div>
          <div className="ap-pool-title">
            {mark(opencode, 19)}
            <strong>OpenCode 子 Agent</strong>
            <span>
              已启用 {enabled} / {pool.length}
            </span>
          </div>
          <p>优先使用会话数最少的模型，数量相同时轮流分配。</p>
        </div>
        {options.length > 0 && (
          <button className="ap-pool-add" aria-expanded={adding} onClick={() => setAdding(!adding)}>
            {adding ? <X size={16} /> : <Plus size={16} />}
            {adding ? '收起' : '添加模型'}
          </button>
        )}
      </div>
      {adding && (
        <div className="ap-pool-options" role="group" aria-label="添加到模型池">
          {options.map((m) => (
            <button key={m.id} onClick={() => add(m)}>
              {mark(icons[m.icon], 16)}
              {m.name}
              <Plus size={14} />
            </button>
          ))}
        </div>
      )}
      <div className="ap-lines">
        {pool.map((m, i) => (
          <div key={m.id} className="ap-pool-model">
            <div className="ap-pool-ident">
              {mark(icons[m.icon], 23)}
              <div>
                <b>{m.name}</b>
                <small>{m.vendor}</small>
              </div>
            </div>
            <span className="ap-pool-count">{m.active} 个会话</span>
            <ModelStatus model={m} next={i === index} />
            <Toggle
              label={m.name}
              checked={m.enabled}
              disabled={enabled === 1 && m.enabled}
              onChange={(on) => toggle(m.id, on)}
            />
          </div>
        ))}
      </div>
      <p className="ap-note" aria-live="polite">
        <Info size={15} />
        {enabled === 1 ? '请至少保留一个启用的模型。' : ''}
        {index < 0
          ? '暂时没有可用模型，新任务将自动排队。'
          : '自动跳过已满或限流的模型，实际分配以任务启动时的负载为准。'}
      </p>
      <div className="ap-lines ap-pool-limit">
        <div className="ap-row">
          <div>
            <b>同时处理的任务数</b>
            <p>超出上限的任务自动排队，正在运行的任务不受影响。</p>
          </div>
          <Stepper
            label="并发 Agent 数量"
            value={limit}
            change={(next) => onChange({ ...value, limit: next })}
            max={8}
          />
        </div>
      </div>
    </div>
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
