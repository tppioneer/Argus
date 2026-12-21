import { listProject } from '../client/catalog.js'
import { activeRows } from '../client/agents.js'
import { AgentIcon } from './Agent.js'
import { HistoryTree } from './Library.js'
import {
  ListFilter,
  Search,
  Archive,
  Bot,
  ChevronRight,
  FolderPlus,
  Inbox,
  Plus,
  Settings,
  SquarePen,
} from 'lucide-react'
import type { Snapshot } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'
import { ProjectIcon } from './Workspace.js'

export function Sidebar({
  state,
  nav,
  pending,
}: {
  state: Snapshot
  nav: Navigation
  pending: number
}) {
  const { project, session, show, pick, folded, toggle, choose, locate, newDraft, disabled } = nav
  return (
    <aside aria-label="项目栏">
      <nav>
        <button
          className={!nav.bot && nav.panel !== 'inbox' && nav.drafting && !session ? 'active' : ''}
          onClick={() => newDraft()}
          disabled={disabled}
        >
          <SquarePen size={18} />
          新建会话
        </button>
        <button onClick={() => show('search')}>
          <Search size={17} />
          搜索
        </button>
        <button className={nav.panel === 'inbox' ? 'active' : ''} onClick={() => show('inbox')}>
          <Inbox size={18} />
          待处理{pending > 0 && <b>{pending}</b>}
        </button>
        <button
          disabled={disabled}
          className={nav.bot && nav.panel !== 'inbox' ? 'active' : ''}
          onClick={() => {
            nav.close()
            nav.openBot(true)
          }}
        >
          <Bot size={18} />
          我的 Bot
        </button>
      </nav>
      <div className="tree">
        <div className="label">
          项目
          <button title="项目管理" aria-label="项目管理" onClick={() => show('projects')}>
            <ListFilter size={16} />
          </button>
          <button title="添加项目" aria-label="添加项目" onClick={pick}>
            <Plus size={16} />
          </button>
        </div>
        {!state.projects.length && (
          <button className="add" onClick={pick}>
            <FolderPlus size={16} />
            添加项目
          </button>
        )}
        {state.projects.map((p) => {
          if (
            p.hidden &&
            project?.id !== p.id &&
            session?.listProjectId !== p.id &&
            !state.sessions.some((s) => listProject(s) === p.id && s.pending)
          )
            return null
          const expanded = !folded.has(p.id)
          const duplicate = state.projects.some((q) => p.id !== q.id && q.name === p.name)
          return (
            <div key={p.id}>
              <div
                className={
                  'project-row ' +
                  (!nav.bot && project?.id === p.id && !session && !nav.drafting ? 'current' : '')
                }
              >
                <button
                  aria-label={(expanded ? '收起 ' : '展开 ') + p.name}
                  aria-expanded={expanded}
                  onClick={() => toggle(p.id)}
                >
                  <ChevronRight size={14} />
                </button>
                <button
                  title={p.path}
                  aria-label={p.name + ' ' + p.path}
                  disabled={disabled}
                  onClick={() => choose(p)}
                >
                  <ProjectIcon id={p.icon ?? p.id} />
                  <span>
                    {p.name}
                    {duplicate && <small>{p.path}</small>}
                  </span>
                </button>
                <button
                  title="新建会话"
                  aria-label={'在 ' + p.name + ' 新建会话'}
                  disabled={disabled}
                  onClick={() => newDraft(p)}
                >
                  <SquarePen size={15} />
                </button>
              </div>
              {expanded &&
                activeRows(state.sessions)
                  .filter((s) => listProject(s) === p.id)
                  .map((s) => (
                    <button
                      key={s.id}
                      className={
                        'thread ' +
                        (!nav.bot && nav.panel !== 'inbox' && s.id === session?.id ? 'active' : '')
                      }
                      onClick={() => locate(s)}
                      data-session-id={s.id}
                      title={
                        s.listProjectId
                          ? s.title +
                            ' · 工作项目 ' +
                            state.projects.find((x) => x.id === s.projectId)?.name
                          : s.title
                      }
                      disabled={disabled}
                    >
                      <AgentIcon id={s.agentId} size={16} />
                      <span>
                        {s.pinned ? '↑ ' : ''}
                        {s.listProjectId && '↗ '}
                        {s.title}
                      </span>
                      {s.pending && <i aria-label="待处理" />}
                      {s.planPausedUntil && <i title="套餐额度已用尽" aria-label="额度暂停" />}
                    </button>
                  ))}
              {expanded && (
                <HistoryTree
                  nav={nav}
                  sessions={state.sessions.filter((s) => listProject(s) === p.id)}
                />
              )}
            </div>
          )
        })}
      </div>
      <button className="archive-trigger" disabled={disabled} onClick={() => show('space')}>
        <Archive size={17} />
        归档与回收
      </button>
      <footer className="profile">
        <button className="user-name" aria-label="个人资料" onClick={() => show('profile')}>
          <span className="userpic" />
          <span>{state.desktop?.displayName ?? 'Alex Chen'}</span>
        </button>
        <button title="设置" aria-label="设置" onClick={() => show('settings')}>
          <Settings size={18} />
        </button>
      </footer>
    </aside>
  )
}
