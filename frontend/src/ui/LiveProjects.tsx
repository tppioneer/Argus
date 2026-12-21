import { useState } from 'react'
import {
  Bot,
  Search,
  Pin,
  Inbox,
  ChevronRight,
  ListFilter,
  Plus,
  Settings,
  SquarePen,
  FolderOpen,
} from 'lucide-react'
import type { LiveProject, LiveSession } from '../client/live.js'
import { ProjectIcon } from './Workspace.js'
import { AgentIcon } from './Agent.js'

import { listProject, inHistory, source } from './LiveCatalog.js'
type Props = {
  search: () => void
  pendingProjects: string[]
  displayName: string
  space: () => void
  rules: number
  botPage: boolean
  bots: () => void
  inbox: () => void
  projects: LiveProject[]
  sessions: LiveSession[]
  project?: LiveProject
  active: string
  busy: boolean
  pick: (project: string, session?: string) => void
  manage: () => void
  folder: () => void
  settings: () => void
}
export function LiveProjects({
  displayName,
  search,
  pendingProjects,
  space,
  rules,
  botPage,
  bots,
  inbox,
  projects,
  sessions,
  project,
  active,
  busy,
  pick,
  manage,
  folder,
  settings,
}: Props) {
  const waiting = sessions.flatMap((s) => (s.Decisions ?? []).filter((d) => d.State === 'pending'))
  const [folded, set] = useState<string[]>([])
  const all: LiveProject[] = sessions.some((s) => !s.ProjectID)
    ? [
        ...projects,
        { ID: '', Name: '本地历史', Directory: '原项目未确认', Available: false, Branch: '' },
      ]
    : projects
  return (
    <aside aria-label="项目栏">
      <nav>
        <button
          disabled={busy}
          className={!botPage && !active ? 'active' : ''}
          onClick={() => (project?.Available ? pick(project.ID) : manage())}
        >
          <SquarePen size={18} />
          新建会话
        </button>
        <button onClick={search} disabled={busy}>
          <Search size={18} />
          搜索
        </button>
        <button onClick={inbox} disabled={busy} aria-label="待处理">
          <Inbox size={18} />
          待处理{waiting.length + rules > 0 && <b>{waiting.length + rules}</b>}
        </button>
        <button
          aria-current={botPage ? 'page' : undefined}
          className={botPage ? 'active' : ''}
          onClick={bots}
          disabled={busy}
        >
          <Bot size={18} />
          我的 Bot
        </button>
      </nav>
      <div className="tree">
        <div className="label">
          项目
          <button aria-label="回收空间" title="回收空间" onClick={space}>
            回收
          </button>
          <button aria-label="项目管理" title="项目管理" onClick={manage}>
            <ListFilter size={16} />
          </button>
          <button aria-label="添加项目" title="添加项目" onClick={folder} disabled={busy}>
            <Plus size={16} />
          </button>
        </div>
        {all.map((p) => {
          const expanded = !folded.includes(p.ID)
          const archive = sessions.filter((s) => s.Archived && s.ProjectID === p.ID)
          const rows = sessions
            .filter((s) => !s.Archived && listProject(s) === p.ID)
            .sort((a, b) => Number(!!b.Pinned) - Number(!!a.Pinned))
          const attention = (s: LiveSession) =>
            !!s.ExecutionID || waiting.some((d) => d.SessionID === s.ID) || !!s.Queue?.length
          const history = rows.filter((s) => inHistory(s) && !attention(s))
          if (
            p.Hidden &&
            p.ID !== project?.ID &&
            !pendingProjects.includes(p.Directory) &&
            !rows.some((s) => s.ID === active || attention(s))
          )
            return null
          function thread(s: LiveSession) {
            const agent = source(s)
            const original =
              s.ProjectID !== p.ID ? projects.find((x) => x.ID === s.ProjectID)?.Name : ''
            return (
              <button
                className={'thread ' + (!botPage && s.ID === active ? 'active' : '')}
                key={s.ID}
                onClick={() => pick(s.ProjectID, s.ID)}
                disabled={busy}
                title={s.Title + ' · ' + agent + ' · ' + s.Directory}
                data-record={s.ID}
              >
                <AgentIcon id={s.Installation?.Agent || 'codex'} size={16} />
                <span>{s.Title}</span>
                {s.Pinned && <Pin size={12} aria-label="已置顶" />}
                {(original || agent !== 'Codex' || rows.some((r) => source(r) !== agent)) && (
                  <small className="source-tag">{original || agent}</small>
                )}
                {waiting.some((d) => d.SessionID === s.ID) ? (
                  <i aria-label="待处理" />
                ) : s.Queue?.length ? (
                  <small>排队 {s.Queue.length}</small>
                ) : s.State === 'running' ? (
                  <i aria-label="运行中" />
                ) : null}
              </button>
            )
          }
          return (
            <div key={p.ID}>
              <div
                className={
                  'project-row ' + (!botPage && project?.ID === p.ID && !active ? 'current' : '')
                }
              >
                <button
                  aria-label={(expanded ? '收起 ' : '展开 ') + p.Name}
                  aria-expanded={expanded}
                  onClick={() =>
                    set(expanded ? [...folded, p.ID] : folded.filter((x) => x !== p.ID))
                  }
                >
                  <ChevronRight size={14} />
                </button>
                <button
                  disabled={busy || !p.Available}
                  title={p.Directory}
                  onClick={() => pick(p.ID)}
                >
                  <ProjectIcon id={p.Icon || 'orbit'} />
                  <span>
                    {p.Name}
                    {(projects.some((q) => q.Name === p.Name && p.ID !== q.ID) || !p.Available) && (
                      <small>{p.Directory}</small>
                    )}
                  </span>
                </button>
                <button
                  aria-label={'在 ' + p.Name + ' 新建会话'}
                  onClick={() => pick(p.ID)}
                  disabled={busy || !p.Available}
                >
                  <SquarePen size={15} />
                </button>
              </div>
              {expanded && (
                <div className="live-history">
                  {rows.filter((s) => !history.includes(s)).map(thread)}
                  {history.length > 0 && (
                    <details>
                      <summary>历史会话 · {history.length}</summary>
                      {history.map(thread)}
                    </details>
                  )}
                  {archive.length > 0 && (
                    <details>
                      <summary>已归档 · {archive.length}</summary>
                      {archive.map(thread)}
                    </details>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <footer className="profile">
        <button className="user-name" onClick={manage}>
          <FolderOpen size={17} />
          {displayName}
        </button>
        <button aria-label="设置" title="设置" onClick={settings}>
          <Settings size={18} />
        </button>
      </footer>
    </aside>
  )
}
