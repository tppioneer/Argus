import { useState } from 'react'
import {
  Bot,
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

type Props = {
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
  const all = sessions.some((s) => !s.ProjectID)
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
          const rows = sessions.filter((s) => !s.Archived && s.ProjectID === p.ID)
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
                  <ProjectIcon id="orbit" />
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
                  {archive.length > 0 && (
                    <details>
                      <summary>已归档 · {archive.length}</summary>
                      {archive.map((s) => (
                        <button
                          className="thread"
                          key={s.ID}
                          title={s.Title}
                          onClick={() => pick(p.ID, s.ID)}
                        >
                          <span>{s.Title}</span>
                        </button>
                      ))}
                    </details>
                  )}
                  {rows.some((s) => s.Imported && !s.Promoted) && (
                    <details>
                      <summary>
                        历史会话 · {rows.filter((s) => s.Imported && !s.Promoted).length}
                      </summary>
                      {rows
                        .filter((s) => s.Imported && !s.Promoted)
                        .map((s) => (
                          <button
                            className="thread"
                            key={s.ID}
                            title={s.Title}
                            onClick={() => pick(p.ID, s.ID)}
                          >
                            <AgentIcon id="codex" size={16} />
                            <span>{s.Title}</span>
                          </button>
                        ))}
                    </details>
                  )}
                  {rows
                    .filter((s) => !s.Imported || s.Promoted)
                    .map((s) => (
                      <button
                        className={'thread ' + (!botPage && s.ID === active ? 'active' : '')}
                        key={s.ID}
                        onClick={() => pick(p.ID, s.ID)}
                        disabled={busy}
                        title={s.Title}
                      >
                        <AgentIcon
                          id={s.Installation?.Agent === 'opencode' ? 'opencode' : 'codex'}
                          size={16}
                        />
                        <span>{s.Title}</span>
                        {waiting.some((d) => d.SessionID === s.ID) && <i aria-label="待处理" />}
                        {s.Queue?.length ? (
                          <small>排队 {s.Queue.length}</small>
                        ) : s.State === 'running' && !waiting.some((d) => d.SessionID === s.ID) ? (
                          <i aria-label="运行中" />
                        ) : null}
                      </button>
                    ))}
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
