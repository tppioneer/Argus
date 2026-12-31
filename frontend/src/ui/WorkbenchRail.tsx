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
  ArrowRight,
  ChevronUp,
  ChevronDown,
  X,
  FolderClosed,
  Settings,
  SquarePen,
} from 'lucide-react'
import { ProjectIcon } from './Workspace.js'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AgentIcon } from './Agent.js'
import { relative } from '../client/subscriptions.js'
import './sidebar.css'

type Action = () => void
export type RailNotice = {
  id: string
  title: string
  project: string
  agent: string
  summary: string
  since?: number
  visit: Action
}
interface RailProps {
  boardRail?: ReactNode
  pinned?: ReactNode
  current?: 'inbox' | 'bots' | 'archive'
  pending: RailNotice[]
  compact: boolean
  name: string
  busy: boolean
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
  const [panel, set] = useState<'pending' | 'pins' | 'projects'>()
  const [foldPins, hidePins] = useState(false)
  const [foldTree, hideTree] = useState(false)
  const rail = useRef<HTMLElement>(null)
  const count = p.pending.length
  useEffect(() => set(undefined), [p.compact, p.current])
  useEffect(() => {
    if (!count && panel === 'pending') set(undefined)
  }, [count, panel])
  useEffect(() => {
    if (!panel) return
    const dismiss = (e: PointerEvent) => {
      if (
        e.target instanceof Element &&
        !rail.current?.contains(e.target) &&
        !e.target.closest('dialog')
      )
        set(undefined)
    }
    const key = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        !document.querySelector('dialog[open],.dropdown-trigger[aria-expanded="true"]')
      ) {
        set(undefined)
        rail.current
          ?.querySelector<HTMLElement>('[data-rail-toggle][aria-expanded="true"]')
          ?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', key)
    }
  }, [panel])
  const active = (id: RailProps['current']) => ({
    className: p.current === id ? 'active' : '',
    'aria-current': p.current === id ? ('page' as const) : undefined,
  })
  const pins = !p.compact || panel === 'pins'
  const projects = !p.compact || panel === 'projects'
  const preview = p.pending
    .slice()
    .sort((a, b) => (a.since || Infinity) - (b.since || Infinity))
    .slice(0, 3)
  return (
    <aside
      aria-label="项目栏"
      ref={rail}
      className={'rail-v3' + (p.compact ? ' mini-rail' : '')}
      onClick={(e) => {
        if (
          e.target instanceof Element &&
          e.target.closest(
            'nav button:not([data-rail-toggle]),.thread,.project-create,.project-row>button:nth-child(2),.archive-trigger,.profile button,.rail-manage,.rail-add [role=option]',
          )
        )
          set(undefined)
      }}
    >
      <nav>
        {p.boardRail}
        <div className="rail-inbox">
          <button
            {...active('inbox')}
            disabled={p.busy}
            onClick={p.inbox}
            aria-label="待处理"
            title="待处理"
          >
            <Inbox size={18} />
            <span>待处理</span>
          </button>
          {count > 0 && (
            <button
              className="rail-badge"
              aria-label={'预览待处理 ' + count}
              title="预览待处理"
              data-rail-toggle
              aria-expanded={panel === 'pending'}
              disabled={p.busy}
              onClick={() => set(panel === 'pending' ? undefined : 'pending')}
            >
              <b>{count}</b>
            </button>
          )}
        </div>
        <button
          {...active('bots')}
          title="我的 Bot"
          aria-label="我的 Bot"
          disabled={p.busy}
          onClick={p.bots}
        >
          <Bot size={18} />
          <span>我的 Bot</span>
        </button>
      </nav>
      {panel === 'pending' && (
        <section className="rail-preview" aria-label="待处理预览">
          <div>
            待处理<small>{count}</small>
            <button aria-label="关闭预览" onClick={() => set(undefined)}>
              <X size={16} />
            </button>
          </div>
          {preview.map((r) => (
            <button
              className="rail-notice"
              key={r.id}
              disabled={p.busy}
              onClick={() => {
                set(undefined)
                r.visit()
              }}
            >
              <AgentIcon id={r.agent} size={17} />
              <span>
                <strong>{r.title}</strong>
                <small>{r.project}</small>
                {!!r.since && <time>{relative(r.since)}</time>}
                <span>{r.summary}</span>
              </span>
            </button>
          ))}
          <button
            className="rail-all"
            disabled={p.busy}
            onClick={() => {
              set(undefined)
              p.inbox()
            }}
          >
            查看全部待处理
            <ArrowRight size={14} />
          </button>
        </section>
      )}
      {p.compact && (
        <div className="rail-actions">
          {!!p.pinned && (
            <button
              title="置顶会话"
              aria-label="置顶会话"
              data-rail-toggle
              aria-expanded={panel === 'pins'}
              onClick={() => set(panel === 'pins' ? undefined : 'pins')}
            >
              <Pin size={18} />
            </button>
          )}
          <button
            title="项目"
            aria-label="项目"
            data-rail-toggle
            aria-expanded={panel === 'projects'}
            onClick={() => set(panel === 'projects' ? undefined : 'projects')}
          >
            <FolderClosed size={18} />
          </button>
        </div>
      )}
      <div className="tree" hidden={!pins && !projects}>
        <div className="rail-tree-inner">
          {!!p.pinned && (
            <section hidden={!pins}>
              <div className="rail-heading">
                <button
                  aria-label="置顶会话分组"
                  aria-expanded={!foldPins}
                  onClick={() => hidePins(!foldPins)}
                >
                  <ChevronDown size={14} />
                  置顶会话
                </button>
              </div>
              <div hidden={foldPins} className="pinned-threads">
                {p.pinned}
              </div>
            </section>
          )}
          <section hidden={!projects}>
            <div className="rail-heading">
              <button
                aria-label="项目分组"
                aria-expanded={!foldTree}
                onClick={() => hideTree(!foldTree)}
              >
                <ChevronDown size={14} />
                项目
              </button>
              <button
                className="rail-manage"
                disabled={p.busy}
                title="项目管理"
                aria-label="项目管理"
                onClick={p.manage}
              >
                <ListFilter size={16} />
              </button>
              {p.sync ? (
                <div className="sc-add rail-add">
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
            <div hidden={foldTree}>{p.children}</div>
          </section>
        </div>
      </div>
      <button
        aria-current={p.current === 'archive' ? 'page' : undefined}
        title="归档与回收"
        aria-label="归档与回收"
        className="archive-trigger"
        disabled={p.busy}
        onClick={p.archive}
      >
        <Archive size={17} />
        <span>归档与回收</span>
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
  remove,
  label,
  compactList,
  count,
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
  remove?: Action
  label?: string
  compactList?: Action
  count?: number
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
      {compactList && (
        <>
          <small className="rail-total">{count}</small>
          <button className="rail-collapse" onClick={compactList}>
            收起
            <ChevronUp size={13} />
          </button>
        </>
      )}
      {edit && (
        <div className="project-edit">
          <Dropdown
            label={'工作区域菜单 · ' + name}
            heading="工作区域"
            value=""
            busy={disabled}
            placement="floating"
            triggerLabel={<Ellipsis size={16} />}
            options={[
              { value: 'edit', label: '项目设置' },
              ...(remove ? [{ value: 'remove', label: '移除' }] : []),
            ]}
            select={(action) => (action === 'remove' ? remove?.() : edit())}
          />
        </div>
      )}
      <button
        className="project-create"
        title={'在 ' + name + ' 新建会话'}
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
