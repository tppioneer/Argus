import { Dropdown, type Option } from './Dropdown.js'
import './rail-tools.css'
import {
  Archive,
  Ellipsis,
  Pin,
  PinOff,
  Bot,
  ChevronRight,
  Inbox,
  ListFilter,
  FolderOpen,
  RefreshCw,
  Plus,
  Search,
  Settings,
  SquarePen,
} from 'lucide-react'
import { ProjectIcon } from './Workspace.js'
import type { ReactNode } from 'react'

type Action = () => void
interface RailProps {
  boardRail?: ReactNode
  pinned?: ReactNode
  current?: 'new' | 'inbox' | 'bots' | 'archive'
  pending: number
  name: string
  busy: boolean
  create: Action
  search: Action
  inbox: Action
  bots: Action
  manage: Action
  sync?: Action
  syncFolder?: Action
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
        {p.boardRail}
      </nav>
      <div className="tree">
        {p.pinned && (
          <>
            <div className="label">置顶</div>
            <div className="pinned-threads">{p.pinned}</div>
          </>
        )}
        <div className="label">
          项目
          <button disabled={p.busy} title="项目管理" aria-label="项目管理" onClick={p.manage}>
            <ListFilter size={16} />
          </button>
          {p.sync ? (
            <div className="sc-add">
              <Dropdown
                label="添加项目"
                heading="添加项目"
                triggerLabel={<Plus size={16} />}
                placement="floating"
                value=""
                busy={p.busy}
                select={(v) => (v === 'sync' ? p.sync?.() : p.syncFolder?.())}
                options={[
                  {
                    value: 'local',
                    icon: <FolderOpen />,
                    label: '打开本地项目',
                    description: '选择目录，匹配已有会话',
                  },
                  {
                    value: 'sync',
                    icon: <RefreshCw />,
                    label: '从 Agent 同步项目',
                    description: '查找项目并持续更新会话',
                  },
                ]}
              />
            </div>
          ) : (
            <button disabled={p.busy} title="添加项目" aria-label="添加项目" onClick={p.add}>
              <Plus size={16} />
            </button>
          )}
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
  edit,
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
  edit?: Action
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
      {edit && (
        <div className="project-edit">
          <Dropdown
            label={'工作区域菜单 · ' + name}
            heading="工作区域"
            value=""
            busy={disabled}
            placement="floating"
            triggerLabel={<Ellipsis size={16} />}
            options={[{ value: 'edit', label: '编辑' }]}
            select={edit}
          />
        </div>
      )}
      <button
        className="project-create"
        title="新增会话"
        aria-label={'在 ' + name + ' 新建会话'}
        onClick={create}
        disabled={disabled || unavailable}
      >
        <SquarePen size={15} />
      </button>
    </div>
  )
}

export function ThreadTools({
  pinned,
  title,
  busy,
  options,
  choose,
}: {
  pinned: boolean
  title: string
  busy: boolean
  options: Option[]
  choose: (action: string) => void
}) {
  const pin = pinned ? '取消置顶' : '置顶'
  return (
    <div className="thread-tools" data-pinned={pinned || undefined}>
      <button
        type="button"
        title={pin}
        aria-label={pin + ' · ' + title}
        onClick={() => choose(pinned ? 'unpin' : 'pin')}
        disabled={busy}
      >
        {pinned ? <PinOff size={14} /> : <Pin size={14} />}
      </button>
      <button
        type="button"
        title="归档"
        aria-label={'归档 · ' + title}
        onClick={() => choose('archive')}
        disabled={busy}
      >
        <Archive size={14} />
      </button>
      <Dropdown
        label={'整理会话 · ' + title}
        heading="整理会话"
        value=""
        busy={busy}
        placement="floating"
        triggerLabel={<Ellipsis size={16} />}
        options={options}
        select={choose}
      />
    </div>
  )
}

export function ThreadRow({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <div
      className="live-thread-row"
      onContextMenu={(e) => {
        const button = e.currentTarget.querySelector<HTMLButtonElement>(
          '.thread-tools .dropdown-trigger',
        )
        if (!button || busy) return
        e.preventDefault()
        button.focus({ preventScroll: true })
        if (button.getAttribute('aria-expanded') === 'false') button.click()
      }}
    >
      {children}
    </div>
  )
}
