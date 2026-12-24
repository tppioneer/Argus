import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { WorkbenchRail, ProjectRow, ThreadRow } from './WorkbenchRail.js'
import type { LiveProject, LiveSession } from '../client/live.js'

import { AgentIcon } from './Agent.js'

import {
  ManageProjects,
  SessionActions,
  threadStatus,
  listProject,
  inHistory,
  source,
} from './LiveCatalog.js'
type Props = {
  section?: 'inbox' | 'archive'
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
  unread: ReadonlySet<string>
  active: string
  busy: boolean
  pick: (project: string, session?: string) => void
  manage: () => void
  folder: () => void
  overview: (id: string) => void
  catalog: boolean
  profile: () => void
  settings: () => void
}
export function LiveProjects({
  section,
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
  unread,
  active,
  busy,
  pick,
  manage,
  folder,
  overview,
  catalog,
  profile,
  settings,
}: Props) {
  const waiting = sessions.flatMap((s) => (s.Decisions ?? []).filter((d) => d.State === 'pending'))
  const [folded, set] = useState<string[]>([])
  const all: LiveProject[] = sessions.some((s) => !s.Archived && !s.ProjectID)
    ? [
        ...projects,
        { ID: '', Name: '未关联项目', Directory: '原项目未确认', Available: false, Branch: '' },
      ]
    : projects
  function thread(s: LiveSession) {
    const agent = source(s)
    const status = threadStatus(s)
    const original =
      s.ProjectID !== listProject(s) ? projects.find((x) => x.ID === s.ProjectID)?.Name : ''
    return (
      <ThreadRow key={s.ID} busy={busy}>
        <button
          className={'thread ' + (!section && !botPage && s.ID === active ? 'active' : '')}
          onClick={() => pick(s.ProjectID, s.ID)}
          disabled={busy}
          title={s.Title + ' · ' + agent + ' · ' + s.Directory}
          data-record={s.ID}
        >
          <span className="thread-agent" title={agent}>
            {unread.has(s.ID) && <span role="img" aria-label="有新回复" className="reply-dot" />}
            <AgentIcon id={s.Installation?.Agent || 'codex'} size={16} />
          </span>
          <span>{s.Title}</span>
          {status && status !== '已连接' && (
            <small className="source-tag" title={status}>
              {status}
            </small>
          )}
          {original && <small className="source-tag">{original}</small>}
          {waiting.some((d) => d.SessionID === s.ID) ? (
            <i aria-label="待处理" />
          ) : s.Queue?.length ? (
            <small>排队 {s.Queue.length}</small>
          ) : s.State === 'waiting_model' ? (
            <small>排队中</small>
          ) : s.State === 'running' ? (
            <i aria-label="运行中" />
          ) : null}
        </button>
        <SessionActions sidebar s={s} projects={projects} busy={busy} />
      </ThreadRow>
    )
  }
  const [editing, edit] = useState<LiveProject>()
  const pinned = sessions.filter((s) => !s.Archived && s.Pinned)
  return (
    <>
      <WorkbenchRail
        pinned={pinned.length > 0 && pinned.map(thread)}
        current={section ?? (botPage ? 'bots' : !active && !catalog ? 'new' : undefined)}
        pending={waiting.length + rules}
        name={displayName}
        busy={busy}
        create={() => (project?.Available ? pick(project.ID) : manage())}
        search={search}
        inbox={inbox}
        bots={bots}
        manage={manage}
        add={folder}
        archive={space}
        profile={profile}
        settings={settings}
      >
        {all.map((p) => {
          const expanded = !folded.includes(p.ID)
          const rows = sessions
            .filter((s) => !s.Archived && !s.Pinned && listProject(s) === p.ID)
            .sort((a, b) => (b.ListOrder || b.Seq) - (a.ListOrder || a.Seq))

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
          return (
            <div key={p.ID}>
              <ProjectRow
                name={p.Name}
                path={p.Directory}
                icon={p.Icon || 'orbit'}
                current={!botPage && project?.ID === p.ID && !active}
                expanded={expanded}
                duplicate={projects.some((q) => q.Name === p.Name && p.ID !== q.ID) || !p.Available}
                disabled={busy}
                unavailable={!p.Available}
                toggle={() => set(expanded ? [...folded, p.ID] : folded.filter((x) => x !== p.ID))}
                select={() => overview(p.ID)}
                edit={p.ID ? () => edit(p) : undefined}
                create={() => pick(p.ID)}
              />
              {expanded && (
                <div className="live-history">
                  {rows.filter((s) => !history.includes(s)).map(thread)}
                  {history.length > 0 && (
                    <details>
                      <summary>
                        <ChevronRight size={14} />
                        历史会话 · {history.length}
                      </summary>
                      {history.map(thread)}
                    </details>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </WorkbenchRail>
      {editing && (
        <ManageProjects
          initial={editing}
          projects={projects}
          sessions={sessions}
          pick={pick}
          folder={folder}
          busy={busy}
          close={() => edit(undefined)}
        />
      )}
    </>
  )
}
