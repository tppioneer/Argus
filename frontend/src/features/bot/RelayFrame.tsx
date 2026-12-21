import { Heading as WinHeading, HistoryRow, Profile, link } from '../../components/shell/Windows'
import React, { useState, useRef, useEffect } from 'react'
import type { Phase, Session as Report } from './dispatch'
import type { BotView, MenuItem, SessionLink, PreviewDocument } from './relayTypes'
import {
  Moon,
  Sun,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileText,
  Inbox,
  PanelLeft,
  Plus,
  Search,
  SquarePen,
  X,
  FileCheck2,
} from 'lucide-react'
import { agent } from './taskTypeConfig'
import { assignedRoute, mayContinue } from './guardedRoutes'
import { Dialog } from './TaskTypes'
import { ProjectIcon } from '../../components/shell/kit'
import { projects } from './hostPlan'
import { names, todo, projectName } from './relayLogic'
import robot from '../../assets/brand/argusBot.svg'

export const nameOf = (p?: string | null) => p?.split(/[\\/]/).pop() ?? ''
export const bodyOf = (document: PreviewDocument) => document.body
export const logo = (name: string, size = 17) => (
  <img width={size} height={size} src={agent(name)?.icon} alt="" />
)
export const avatar = (size = 32) => <img width={size} src={robot} alt="" />
const project = (key: string) => projects.find((p) => p.id === key)
export const Project = ({ id }: { id: string | null }) =>
  !id ? null : (
    <span className="rl-project">
      <ProjectIcon icon={project(id)?.icon ?? 0} />
      {projectName(id)}
    </span>
  )
export const MD = ({ size = 18 }) => (
  <span className="rl-md">
    <FileText size={size} />
  </span>
)
export function RouteBadge({ row }: { row: Report }) {
  if (!row.scope || row.phase === 'project') return null
  const zone = assignedRoute(row).zone
  const blocked = row.phase === 'blocked' || !mayContinue(row)
  return (
    <span className="rl-route-zone" data-zone={blocked ? 'blocked' : zone}>
      {blocked ? '仅内部模型' : (zone === 'external' ? '外部' : '内部') + ' · ' + row.model}
    </span>
  )
}
export const Flag = ({ row }: { row: Report }) => (
  <span className={'rl-flag rl-' + row.phase}>
    {['fix', 'analysis'].includes(row.phase) ? (
      <span className="rl-pulse-dot" />
    ) : row.phase === 'done' ? (
      <CheckCircle2 size={14} />
    ) : todo(row) || row.phase === 'queued' ? (
      <Clock3 size={14} />
    ) : (
      <FileCheck2 size={14} />
    )}
    {names[row.phase]}
  </span>
)
export function Waiting({ row }: { row: Report }) {
  if (row.waitingForBot)
    return (
      <p className="rl-waiting" role="status">
        当前 Bot 的并发任务已满。有空位时自动开始{row.waitingFor === 'fix' ? '修改' : '只读分析'}。
      </p>
    )
  if (row.models && (!row.models.length || (row.model && !row.models.includes(row.model))))
    return (
      <p className="rl-waiting" role="status">
        请在设置中恢复 {row.worker} {row.model} 的接入后继续。
      </p>
    )
  return (
    <p className="rl-waiting" role="status">
      {row.model
        ? '等待原模型 ' +
          row.model +
          ' 可用，再继续' +
          (row.waitingFor === 'fix' ? '修改。' : '分析。')
        : '等待 ' + row.worker + ' 有可用模型后自动开始只读分析。'}
    </p>
  )
}
export const revision = (row: Report) => 'v' + ((row.revision || 0) + 1)
export const reviewable = (row?: Report) =>
  row?.projectId &&
  row.plan &&
  row.files?.length &&
  (row.phase === 'review' || (row.phase === 'ready' && !row.submitted)) &&
  (!row.scope || mayContinue(row))
export function stats(rows: Pick<Report, 'phase'>[]) {
  const phases: Phase[] = [
    'done',
    'fix',
    'review',
    'analysis',
    'queued',
    'project',
    'blocked',
    'ready',
    'answered',
    'declined',
  ]
  return phases
    .map((phase) => [phase, rows.filter((r) => r.phase === phase).length] as const)
    .filter(([, n]) => n)
    .map(([phase, n]) => n + ' 项' + names[phase])
    .join(' · ')
}
export const QuietContext = React.createContext<[boolean, (value: boolean) => void]>([
  true,
  () => {},
])
export function Quiet() {
  const [quiet, set] = React.useContext(QuietContext)
  const [show, toggle] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!show) return
    const hide = (e: PointerEvent | KeyboardEvent) => {
      if (
        !(e.target instanceof Node) ||
        !ref.current?.contains(e.target) ||
        ('key' in e && e.key === 'Escape')
      )
        toggle(false)
    }
    window.addEventListener('pointerdown', hide)
    window.addEventListener('keydown', hide)
    return () => {
      window.removeEventListener('pointerdown', hide)
      window.removeEventListener('keydown', hide)
    }
  }, [show])
  return (
    <div className="rl-quiet" ref={ref}>
      <button onClick={() => toggle(!show)} aria-expanded={show}>
        {quiet ? <Moon size={15} /> : <Sun size={15} />}
        {quiet ? '专注中' : '随时查看'}
        <ChevronDown size={13} />
      </button>
      {show && (
        <div className="rl-quiet-panel">
          <strong>后台提醒</strong>
          {(
            [
              [true, '在工作间隙提示', '收起各会话的进度，只显示决策数。'],
              [false, '随时查看进度', '在侧栏显示各个会话的状态。'],
            ] as const
          ).map(([k, title, note]) => (
            <button
              key={title}
              onClick={() => {
                set(k)
                toggle(false)
              }}
            >
              <span>
                {title}
                <small>{note}</small>
              </span>
              {quiet === k && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export function Menu<T extends SessionLink>({
  view,
  nav,
  extraPending = 0,
  orbitJobs,
  sessions,
  focus,
  open,
  newOne,
}: {
  view: BotView
  orbitJobs?: React.ReactNode
  extraPending?: number
  nav: (item: MenuItem) => void
  sessions: T[]
  focus?: string | null
  open: (row: T) => void
  newOne: (id?: string) => void
}) {
  const [quiet] = React.useContext(QuietContext)
  const groups = [
    ['new', '新建会话', SquarePen],
    ['search', '搜索', Search],
    ['inbox', '待处理', Inbox],
    ['bot', '我的 Bot', Bot],
  ] as const
  const pending = sessions.filter(todo).length + extraPending
  const [fold, toggle] = useState<string[]>([])
  return (
    <aside>
      <div className="windowbar">
        <div className="traffic">
          <i />
          <i />
          <i />
        </div>
        <PanelLeft size={18} />
      </div>
      <div className="navlist">
        {groups.map(([key, label, Icon]) => (
          <button key={key} className={view === key ? 'active' : ''} onClick={() => nav(key)}>
            <Icon />
            {label}
            {key === 'inbox' && pending > 0 && <b className="count">{pending}</b>}
          </button>
        ))}
      </div>
      <div className="tree">
        <div className="label">
          <button onClick={() => link('thread.html#projects')}>项目</button>
          <span />
          <button title="新建独立会话" onClick={() => newOne()}>
            <Plus size={16} />
          </button>
        </div>
        {projects.map((p) => {
          const rows = sessions.filter((r) => r.projectId === p.id)
          const closed = fold.includes(p.id)
          return (
            <div className="project" key={p.id}>
              <WinHeading
                index={p.icon}
                closed={closed}
                toggle={() => toggle(closed ? fold.filter((id) => id !== p.id) : [...fold, p.id])}
                create={() => newOne(p.id)}
              />
              {!closed && p.id === 'orbit' && orbitJobs}
              {!closed &&
                rows.map((s) => (
                  <button
                    key={s.sessionId}
                    className={
                      'thread rl-thread' +
                      (view === 'session' && focus === s.sessionId ? ' active' : '')
                    }
                    onClick={() => open(s)}
                    title={s.title}
                  >
                    {logo(s.worker, 15)}
                    <b>{s.title}</b>
                    {!quiet && <small>{names[s.phase]}</small>}
                  </button>
                ))}
              {!closed && <HistoryRow p={p.icon} />}
              {!closed && !rows.length && (
                <button className="rl-blank" onClick={() => newOne(p.id)}>
                  <Plus size={14} />
                  新建会话
                </button>
              )}
            </div>
          )
        })}
      </div>
      <Profile />
    </aside>
  )
}
export function Modal({
  title,
  close,
  children,
  kind = '',
}: {
  title: string
  close: () => void
  children: React.ReactNode
  kind?: string
}) {
  return (
    <Dialog kind={'rl-modal ' + kind} close={close}>
      <header>
        <h2>{title}</h2>
        <button aria-label="关闭" onClick={close}>
          <X size={16} />
        </button>
      </header>
      {children}
    </Dialog>
  )
}
