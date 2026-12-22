import {
  Archive,
  Bot,
  ChevronRight,
  Inbox,
  ListFilter,
  Plus,
  Search,
  Settings,
  SquarePen,
} from 'lucide-react'
import { ProjectIcon } from './Workspace.js'
import type { ReactNode } from 'react'

type Action = () => void
interface RailProps {
  current?: 'new' | 'inbox' | 'bots' | 'archive'
  pending: number
  name: string
  busy: boolean
  create: Action
  search: Action
  inbox: Action
  bots: Action
  manage: Action
  add: Action
  archive: Action
  profile: Action
  settings: Action
  children: ReactNode
}
export function WorkbenchRail(p: RailProps) {
  const active = (id: RailProps['current']) => ({
    className: p.current === id ? 'active' : '',
    'aria-current': p.current === id ? ('page' as const) : undefined,
  })
  return (
    <aside aria-label="项目栏">
      <nav>
        <button {...active('new')} disabled={p.busy} onClick={p.create}>
          <SquarePen size={18} />
          新建会话
        </button>
        <button disabled={p.busy} onClick={p.search}>
          <Search size={17} />
          搜索
        </button>
        <button {...active('inbox')} disabled={p.busy} onClick={p.inbox} aria-label="待处理">
          <Inbox size={18} />
          待处理{p.pending > 0 && <b>{p.pending}</b>}
        </button>
        <button {...active('bots')} disabled={p.busy} onClick={p.bots}>
          <Bot size={18} />
          我的 Bot
        </button>
      </nav>
      <div className="tree">
        <div className="label">
          项目
          <button disabled={p.busy} title="项目管理" aria-label="项目管理" onClick={p.manage}>
            <ListFilter size={16} />
          </button>
          <button disabled={p.busy} title="添加项目" aria-label="添加项目" onClick={p.add}>
            <Plus size={16} />
          </button>
        </div>
        {p.children}
      </div>
      <button
        aria-current={p.current === 'archive' ? 'page' : undefined}
        className="archive-trigger"
        disabled={p.busy}
        onClick={p.archive}
      >
        <Archive size={17} />
        归档与回收
      </button>
      <footer className="profile">
        <button className="user-name" aria-label="个人资料" onClick={p.profile}>
          <span className="userpic" />
          <span>{p.name}</span>
        </button>
        <button title="设置" aria-label="设置" onClick={p.settings}>
          <Settings size={18} />
        </button>
      </footer>
    </aside>
  )
}
export function ProjectRow({
  current,
  expanded,
  name,
  path,
  icon,
  duplicate,
  disabled,
  unavailable,
  toggle,
  select,
  create,
  label,
}: {
  current: boolean
  expanded: boolean
  name: string
  path: string
  icon: string
  duplicate: boolean
  disabled: boolean
  unavailable?: boolean
  toggle: Action
  select: Action
  create: Action
  label?: string
}) {
  return (
    <div className={'project-row ' + (current ? 'current' : '')}>
      <button
        aria-label={(expanded ? '收起 ' : '展开 ') + name}
        aria-expanded={expanded}
        onClick={toggle}
      >
        <ChevronRight size={14} />
      </button>
      <button title={path} aria-label={label} disabled={disabled} onClick={select}>
        <ProjectIcon id={icon} />
        <span>
          {name}
          {duplicate && <small>{path}</small>}
        </span>
      </button>
      <button
        title="新建会话"
        aria-label={'在 ' + name + ' 新建会话'}
        onClick={create}
        disabled={disabled || unavailable}
      >
        <SquarePen size={15} />
      </button>
    </div>
  )
}
