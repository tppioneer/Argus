import { HelperRow, type HelperRail } from './ProjectAssistant.js'
import { useDirectory } from '../client/directory.js'
import { AvailabilityHint } from './AvailabilityHint.js'
import { LoaderCircle } from 'lucide-react'
import { RailState } from './RailState.js'
import { RailProject } from './RailProject.js'
import { useState, useEffect } from 'react'
import { WorkbenchRail, ThreadRow } from './WorkbenchRail.js'
import type { LiveProject, LiveSession, LiveDecision } from '../client/live.js'

import { AgentIcon } from './Agent.js'

import { ManageProjects, SessionActions, threadStatus, listProject, source } from './LiveCatalog.js'
import { type SyncActions, type Entry, projectEntries } from '../client/subscriptions.js'
type Props = {
  progress?: string
  rail: HelperRail
  boardRail: React.ReactNode
  sync: SyncActions
  remove: (project: LiveProject) => void
  section?: 'inbox' | 'archive'
  compact: boolean
  pendingProjects: string[]
  displayName: string
  space: () => void
  rules: { Title: string; Directory: string; Decisions: LiveDecision[] }[]
  botPage: boolean
  bots: () => void
  inbox: (target?: string) => void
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
  progress,
  rail,
  boardRail,
  sync,
  remove,
  section,
  displayName,
  compact,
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
  const waiting = new Set(
    sessions.filter((s) => s.Decisions?.some((d) => d.State === 'pending')).map((s) => s.ID),
  )
  const [folded, set] = useState<Record<string, boolean>>({})
  const selected = sessions.find((s) => s.ID === active)
  const currentID = rail.active || (selected ? listProject(selected) : project?.ID)
  const [initialID, remember] = useState<string>()
  const first = currentID ?? projects.find((p) => !p.Hidden)?.ID
  useEffect(() => {
    if (first !== undefined) remember((old) => old ?? first)
  }, [first])
  useEffect(() => {
    if (currentID !== undefined) set((prev) => ({ ...prev, [currentID]: false }))
  }, [currentID, active])
  const { labels: programNames } = useDirectory()
  const notices = [...sessions, ...rules].flatMap((s) =>
    (s.Decisions || [])
      .filter((d) => d.State === 'pending')
      .map((d) => {
        const q = d.Questions?.[0]
        const owner = 'ID' in s ? s : undefined
        return {
          id: d.ID,
          title: s.Title,
          agent: owner?.Installation?.Agent || 'bot',
          project:
            projects.find((p) => p.Directory === s.Directory)?.Name ||
            (owner ? '未关联项目' : '我的 Bot'),
          summary: q && !q.IsSecret ? q.Question : '请打开查看待处理事项',
          since: d.WaitingSince,
          visit: () => (owner && !owner.Archived ? pick(owner.ProjectID, owner.ID) : inbox(d.ID)),
        }
      }),
  )
  const all: LiveProject[] = sessions.some((s) => !s.Archived && !s.ProjectID)
    ? [
        ...projects,
        { ID: '', Name: '未关联项目', Directory: '原项目未确认', Available: false, Branch: '' },
      ]
    : projects
  function thread(s: LiveSession) {
    const agent = source(s, programNames)
    const status = threadStatus(s)
    const linked = sync.rows.find((x) => x.Session === s.ID || (!!s.IndexID && x.ID === s.IndexID))
    const opening = !!sync.opening && (sync.opening === linked?.ID || sync.opening === s.IndexID)
    const stage = (s.ID === active && progress) || (opening ? '正在读取原生会话…' : '')
    const original =
      s.ProjectID !== listProject(s) ? projects.find((x) => x.ID === s.ProjectID)?.Name : ''
    return (
      <ThreadRow key={s.IndexID || s.ID} busy={busy}>
        <button
          className={
            'thread ' +
            (stage ? 'sending-stage ' : '') +
            (!section && !botPage && s.ID === active ? 'active' : '')
          }
          onClick={() => {
            if (linked)
              void sync.open({
                local: s,
                meta: linked,
                id: s.ID,
                agent: linked.Agent,
                date: linked.Updated,
                title: s.Title,
              })
            else pick(s.ProjectID, s.ID)
          }}
          disabled={busy || opening}
          aria-busy={opening || undefined}
          title={s.Title + ' · ' + agent + ' · ' + s.Directory}
          data-record={s.ID}
        >
          <span className="thread-agent" title={agent}>
            {unread.has(s.ID) && <span role="img" aria-label="有新回复" className="reply-dot" />}
            <AgentIcon id={s.Installation?.Agent || 'codex'} size={16} />
          </span>
          {stage ? (
            <span className="thread-progress">
              <span>{s.Title}</span>
              <span role="status">
                <LoaderCircle size={12} />
                {stage}
              </span>
            </span>
          ) : (
            <>
              <span>{s.Title}</span>
              {status && status !== '已连接' && (
                <small
                  className={'source-tag' + (status === '暂不可用' ? ' unavailable-tag' : '')}
                  title={status === '暂不可用' ? '' : status}
                >
                  <AvailabilityHint
                    reason={status === '暂不可用' ? s.NativeReason || s.NativeState : undefined}
                  >
                    {status}
                  </AvailabilityHint>
                </small>
              )}
              {original && <small className="source-tag">{original}</small>}
              <RailState
                state={s.LatestFailed && !s.ExecutionID ? 'failed' : s.State}
                pending={
                  waiting.has(s.ID)
                    ? s.Decisions?.some((d) => d.State === 'pending' && d.Permission)
                      ? 'permission'
                      : 'reply'
                    : undefined
                }
                count={s.Queue?.length}
                completion={s.LatestReply}
              />
            </>
          )}
        </button>
        <SessionActions sidebar sync={sync} s={s} projects={projects} busy={busy} />
      </ThreadRow>
    )
  }
  const entry = (r: Entry) => {
    if (r.local) return thread(r.local)
    const opening = sync.opening === (r.meta?.ID || r.id)
    return (
      <ThreadRow key={r.meta?.ID || r.id} busy={busy}>
        <button
          className={'thread ' + (opening ? 'sending-stage' : '')}
          title={r.title}
          disabled={busy || opening}
          aria-busy={opening || undefined}
          onClick={() => void sync.open(r)}
        >
          <span className="thread-agent">
            {r.meta?.Fresh && !opening && (
              <span role="img" aria-label="新同步" className="reply-dot" />
            )}
            <AgentIcon id={r.agent} size={16} />
          </span>
          {opening ? (
            <span className="thread-progress">
              <span>{r.title}</span>
              <span role="status">
                <LoaderCircle size={12} />
                正在读取原生会话…
              </span>
            </span>
          ) : (
            <span>{r.title}</span>
          )}
        </button>
        <SessionActions sidebar sync={sync} index={r.meta} projects={projects} busy={busy} />
      </ThreadRow>
    )
  }

  const [editing, edit] = useState<LiveProject>()
  const pinned = sessions.filter((s) => !s.Archived && !s.BotOwner && s.Pinned)
  const indexedPins = projects
    .filter((p) => !p.Hidden)
    .flatMap((p) =>
      projectEntries(p.ID, sessions, sync.rows).filter((r) => !r.local && r.meta?.Pinned),
    )
  return (
    <>
      <WorkbenchRail
        boardRail={boardRail}
        pinned={
          !!(pinned.length || indexedPins.length) && [
            ...pinned.map(thread),
            ...indexedPins.map(entry),
          ]
        }
        current={section ?? (botPage ? 'bots' : undefined)}
        pending={notices}
        compact={compact}
        name={displayName}
        busy={busy}
        inbox={() => inbox()}
        bots={bots}
        manage={manage}
        add={folder}
        sync={() => sync.edit({})}
        syncFolder={() => void sync.folder()}
        archive={space}
        profile={profile}
        settings={settings}
      >
        {all.map((p) => {
          const expanded = !(folded[p.ID] ?? (p.ID !== (initialID ?? first) && p.ID !== currentID))

          const attention = (s: LiveSession) =>
            !!s.ExecutionID || waiting.has(s.ID) || !!s.Queue?.length
          const recent = projectEntries(p.ID, sessions, sync.rows).filter(
            (r) => !(r.local ? r.local.Pinned || r.local.BotOwner : r.meta?.Pinned),
          )
          if (
            p.Hidden &&
            p.ID !== project?.ID &&
            !pendingProjects.includes(p.Directory) &&
            !recent.some(({ local }) => local && (local.ID === active || attention(local)))
          )
            return null
          return (
            <RailProject
              assistant={<HelperRow rail={rail} id={p.ID} />}
              key={p.ID}
              context={p.ID === project?.ID}
              items={recent}
              drafting={!botPage && !catalog && !active && p.ID === project?.ID}
              name={p.Name}
              path={p.Directory}
              icon={p.Icon || 'orbit'}
              current={!botPage && catalog && project?.ID === p.ID && !active}
              expanded={expanded}
              duplicate={projects.some((q) => q.Name === p.Name && p.ID !== q.ID) || !p.Available}
              disabled={busy}
              unavailable={!p.Available}
              toggle={() => set((old) => ({ ...old, [p.ID]: expanded }))}
              select={() => overview(p.ID)}
              edit={p.ID ? () => edit(p) : undefined}
              remove={p.ID ? () => remove(p) : undefined}
              create={() => {
                set((old) => ({ ...old, [p.ID]: false }))
                pick(p.ID)
              }}
              render={entry}
            />
          )
        })}
      </WorkbenchRail>
      {editing && (
        <ManageProjects
          sync={sync}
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
