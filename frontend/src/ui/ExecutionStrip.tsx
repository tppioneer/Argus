import { useState, useEffect } from 'react'
import {
  Circle,
  CircleCheck,
  LoaderCircle,
  ShieldQuestion,
  MessageCircleQuestion,
  Terminal,
  FolderOpen,
  ShieldCheck,
} from 'lucide-react'
import type { LiveSession, LiveDecision } from '../client/live.js'
import { CopyText } from './MessageParts.js'
import './execution-strip.css'

export function commandApproval(d?: LiveDecision) {
  const q = d?.Questions?.[0]
  if (
    !d?.Permission ||
    !d.Blocking ||
    d.Questions.length !== 1 ||
    !q?.Execution?.Command ||
    q.IsSecret
  )
    return
  if (['允许一次', '拒绝'].every((label) => q.Options?.some((o) => o.Label === label)))
    return q.Execution
  return undefined
}
export function CommandApproval({
  d,
  agent,
  busy,
  respond,
}: {
  d: LiveDecision
  agent: string
  busy: boolean
  respond: (d: LiveDecision, answers: Record<string, string>) => void
}) {
  const x = commandApproval(d)
  if (!x) return null
  const reply = (choice: string) => respond(d, { [d.Questions[0]!.ID]: choice })
  return (
    <section className="command-approval" aria-label="等待授权" data-request={d.ID}>
      <h3>
        <ShieldQuestion size={20} />
        允许 {agent} 运行这条命令吗？
      </h3>
      {x.Reason && <p>{x.Reason}</p>}
      <section className="command-body">
        <header>
          <Terminal size={15} />
          执行命令
          <CopyText label="复制命令" value={x.Command} />
        </header>
        <pre>{x.Command}</pre>
      </section>
      {x.Cwd && (
        <address>
          <FolderOpen size={15} />
          工作目录 <code>{x.Cwd}</code>
        </address>
      )}
      {x.Extra && <pre>{x.Extra}</pre>}
      <footer>
        <ShieldCheck size={15} />
        本次授权仅对这条命令生效，会话权限不变
        <button disabled={busy} onClick={() => reply('拒绝')}>
          拒绝
        </button>
        <button className="primary" disabled={busy} onClick={() => reply('允许一次')}>
          允许一次
        </button>
      </footer>
    </section>
  )
}

export function TurnSteps({ steps }: { steps: NonNullable<LiveSession['Steps']> }) {
  return (
    <ol className="turn-steps">
      {steps.map((s, i) => {
        const done = s.Status === 'completed',
          running = s.Status === 'inProgress'
        const Icon = done ? CircleCheck : running ? LoaderCircle : Circle
        return (
          <li key={i} data-step={s.Status}>
            <Icon size={16} />
            {s.Step}
            <small>
              {done ? '已完成' : running ? '执行中' : s.Status === 'pending' ? '待执行' : s.Status}
            </small>
          </li>
        )
      })}
    </ol>
  )
}

function Elapsed({ start }: { start: number }) {
  const [now, set] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => set(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const seconds = Math.max(0, Math.floor((now - start) / 1000))
  return (
    <time>
      {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
    </time>
  )
}
export function ExecutionStrip({
  handoff,
  start,
  steps,
  pending,
  jump,
}: {
  handoff?: string
  start?: number
  steps?: LiveSession['Steps']
  pending?: LiveDecision
  jump?: () => void
}) {
  const Icon = pending?.Permission ? ShieldQuestion : pending ? MessageCircleQuestion : LoaderCircle
  const label = pending?.Permission
    ? '等待授权，回复草稿已保留'
    : pending
      ? '等待答复'
      : handoff
        ? handoff + ' 正在整理移交摘要，可切换会话'
        : '正在执行'
  const info = (
    <>
      <Icon size={16} />
      {label}
      {!pending && !!steps?.length && (
        <span>
          ·　{steps.filter((s) => s.Status === 'completed').length} / {steps.length} 步
        </span>
      )}
    </>
  )
  return (
    <div className="turn-strip" data-wait={!!pending}>
      {jump ? (
        <button onClick={jump} title="查看授权请求">
          {info}
        </button>
      ) : (
        info
      )}
      {!pending && !!start && <Elapsed start={start} />}
    </div>
  )
}

export function Usage({
  context,
  empty = '本地演示没有上下文用量',
}: {
  context?: LiveSession['Context']
  empty?: string
}) {
  const percent = context?.Capacity
    ? Math.min(100, Math.round((100 * context.Used) / context.Capacity))
    : undefined
  return (
    <span
      className="turn-usage"
      title={
        context?.Capacity
          ? context.Used.toLocaleString() + ' / ' + context.Capacity.toLocaleString() + ' tokens'
          : empty
      }
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <circle cx="8" cy="8" r="6" opacity=".23" />
        <circle
          cx="8"
          cy="8"
          r="6"
          pathLength="100"
          strokeDasharray={(percent ?? 0) + ' 100'}
          transform="rotate(-90 8 8)"
        />
      </svg>
      上下文 {percent === undefined ? '--' : percent === 0 && context?.Used ? '<1%' : percent + '%'}
    </span>
  )
}
