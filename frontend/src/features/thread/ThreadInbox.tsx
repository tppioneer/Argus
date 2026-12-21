import { useState } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Inbox,
  ChevronRight,
  Plus,
  LockKeyhole,
  SquareTerminal,
  MessageCircleQuestion,
  CheckCircle2,
  GitBranch,
} from 'lucide-react'
import { ProjectIcon, BIcon } from '../../components/shell/kit'

type PendingItem = {
  id: string
  session: string
  title: string
  project: string
  icon: number
  thread: string
  name: string
  provider: string
  event: string
  time: string
  intro: string
  question: string
  options?: [title: string, description: string][]
}

type ActionProps = {
  row: PendingItem
  confirm: (answer: string) => void
  later: () => void
}
type CheckpointProps = {
  pending: PendingItem[]
  open: () => void
  later: () => void
}
type InboxProps = {
  pending: PendingItem[]
  resolutions: Partial<Record<string, string>>
  confirm: (row: PendingItem, answer: string) => boolean
  back: () => void
  origin: string
}

export const examples: PendingItem[] = [
  {
    id: 'credentials',
    session: 's3',
    title: '选择登录凭证方案',
    project: 'Nova API',
    icon: 1,
    thread: '设计用户鉴权接口',
    name: 'Codex',
    provider: 'OpenAI',
    event: '需要选择',
    time: '刚刚',
    intro: '在设计鉴权接口前，我需要确认登录凭证的类型和续期方式。',
    question: '客户端应该如何保持登录状态？',
    options: [
      ['短期令牌 + 刷新令牌', '适合 Web 和移动端，可单独撤销设备授权。'],
      ['服务端 Session', '通过 Cookie 维持会话，由服务端管理状态。'],
      ['单一 JWT', '实现简单，凭证过期后需要重新登录。'],
    ],
  },
  {
    id: 'command',
    session: 's1',
    title: '请求执行构建命令',
    project: 'Orbit Web',
    icon: 0,
    thread: '优化首页加载性能',
    name: 'Claude Code',
    provider: 'Anthropic',
    event: '命令授权',
    time: '4 分钟前',
    intro: '我需要重新构建项目，核对本次调整对首页包体积的影响。',
    question: '允许在 Orbit Web 运行构建命令吗？',
  },
]

export function Checkpoint({ pending, open, later }: CheckpointProps) {
  if (!pending.length) return null
  const many = pending.length > 1
  return (
    <div className="th-checkpoint">
      <div className="th-line">
        <Inbox size={16} />
        <b>{pending.length} 个决定待处理</b>
        <small>后台会话</small>
      </div>
      <p>
        {many
          ? 'Nova API 需要选择登录凭证。Orbit Web 有一条构建命令待授权。'
          : pending[0].project + ' · ' + pending[0].title}
      </p>
      <div className="th-line">
        <button data-decision="secondary" onClick={later}>
          稍后再看
        </button>
        <button className="btn primary" onClick={open}>
          现在处理
          <ArrowRight size={15} />
        </button>
      </div>
    </div>
  )
}
function Choice({ row, confirm, later }: ActionProps) {
  const [idx, pick] = useState(0),
    [custom, input] = useState('')
  if (!row.options?.length) return null
  const selected = idx === -1 ? custom.trim() : row.options[idx][0]
  return (
    <>
      <div className="th-kind">
        <MessageCircleQuestion size={16} />
        等待你选择
      </div>
      <h2>{row.question}</h2>
      <div role="radiogroup" className="th-opts">
        {row.options.map(([a, b], i) => (
          <button role="radio" aria-checked={idx === i} key={a} onClick={() => pick(i)}>
            <i />
            <span>
              {a}
              {!i && <small>推荐</small>}
              <p>{b}</p>
            </span>
          </button>
        ))}
        {idx === -1 ? (
          <input
            className="th-custom"
            autoFocus
            placeholder="输入补充要求"
            value={custom}
            onChange={(e) => input(e.target.value)}
          />
        ) : (
          <button className="th-other" onClick={() => pick(-1)}>
            <Plus size={16} />
            其他，输入你的想法
          </button>
        )}
      </div>
      <div className="th-actions">
        <button data-decision="secondary" onClick={later}>
          稍后处理
        </button>
        <button className="btn primary" disabled={!selected} onClick={() => confirm(selected)}>
          确认并继续
        </button>
      </div>
    </>
  )
}
function Command({ row, confirm, later }: ActionProps) {
  return (
    <>
      <div className="th-kind th-amber">
        <LockKeyhole size={15} />
        单次授权
      </div>
      <h2>{row.question}</h2>
      <div className="th-command">
        <div className="th-line">
          <SquareTerminal size={16} />
          D:\Projects\orbit-web
          <span />
          <GitBranch size={14} />
          main
        </div>
        <code>
          <span>PS&gt;</span> pnpm build
        </code>
      </div>
      <div className="th-impact">
        <b>执行范围</b>
        <p>执行项目的 build 脚本，可能更新本地构建产物。其他命令和会话仍需单独授权。</p>
      </div>
      <div className="th-actions">
        <button data-decision="secondary" onClick={later}>
          稍后处理
        </button>
        <button data-decision="decline" className="th-refuse" onClick={() => confirm('已拒绝执行')}>
          拒绝
        </button>
        <button className="btn primary" onClick={() => confirm('已允许本次构建')}>
          <ShieldCheck size={15} />
          仅允许本次
        </button>
      </div>
    </>
  )
}
export default function ThreadInbox({ pending, resolutions, confirm, back, origin }: InboxProps) {
  const [hist, showHist] = useState(false),
    [choice, select] = useState<string | null>(null)
  const rows = hist ? examples.filter((x) => resolutions[x.id]) : pending
  const rr = rows.find((x) => x.id === choice) || rows[0]
  const goNext = () => {
    const i = rows.indexOf(rr)
    if (rows.length > 1) select(rows[(i + 1) % rows.length].id)
    else back()
  }
  const reply = (answer: string) => {
    if (confirm(rr, answer)) goNext()
  }
  const args = { row: rr, confirm: reply, later: goNext }
  return (
    <div className="th-inbox">
      <header className="topbar">
        <strong>待处理</strong>
        <div className="th-grow" />
        <button onClick={back} className="th-back">
          <ArrowLeft size={15} />
          回到「{origin}」
        </button>
      </header>
      <div className="th-body">
        <div className="th-queue">
          <div className="theme-options">
            {['待我处理', '已处理'].map((s, i) => (
              <button
                key={s}
                className={Number(hist) === i ? 'active' : ''}
                onClick={() => {
                  showHist(Boolean(i))
                  select(null)
                }}
              >
                {s}
              </button>
            ))}
          </div>
          {rows.map((r) => (
            <button
              key={r.id}
              className={'th-task' + (rr === r ? ' th-selected' : '')}
              onClick={() => select(r.id)}
            >
              <div className="th-line">
                <BIcon provider={r.provider} size={18} />
                {r.name}
                <small>{r.time}</small>
              </div>
              <strong>{r.title}</strong>
              <div className="th-line">
                {r.project}
                <small className={r.icon ? 'th-label' : 'th-label th-lock'}>
                  {hist ? '已处理' : r.event}
                </small>
              </div>
            </button>
          ))}
        </div>
        {!rr ? (
          <div className="th-empty">{hist ? '暂时没有已处理的决定' : '所有决定已处理'}</div>
        ) : (
          <div className="th-preview">
            <div className="th-context">
              <ProjectIcon icon={rr.icon} />
              {rr.project}
              <ChevronRight size={14} />
              {rr.thread}
            </div>
            <div className="th-center">
              <div className="th-line">
                <BIcon size={22} provider={rr.provider} />
                <strong>{rr.name}</strong>
                <time>{rr.time}</time>
              </div>
              <p>{rr.intro}</p>
              <div className="th-query" key={rr.id}>
                {hist ? (
                  <>
                    <div className="th-kind">
                      <CheckCircle2 size={16} />
                      已处理
                    </div>
                    <h2>{rr.question}</h2>
                    <p>{resolutions[rr.id]}</p>
                  </>
                ) : rr.options ? (
                  <Choice {...args} />
                ) : (
                  <Command {...args} />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
