import { useState } from 'react'
import { ProjectName } from './ProjectCatalog.js'
import { SessionMenu } from './SessionMenu.js'
import { agentName } from '../client/agents.js'
import { listProject } from '../client/catalog.js'
import { activeRows } from '../client/agents.js'
import { AgentIcon } from './Agent.js'
import { HistoryTree } from './Library.js'
import { WorkbenchRail, ProjectRow, ThreadRow } from './WorkbenchRail.js'

import type { Snapshot } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'

export function Sidebar({
  boardRail,
  boardActive,
  state,
  nav,
  pending,
}: {
  boardRail: React.ReactNode
  boardActive: boolean
  state: Snapshot
  nav: Navigation
  pending: number
}) {
  const { project, session, show, pick, folded, toggle, choose, locate, newDraft, disabled } = nav
  const [editing, edit] = useState<Snapshot['projects'][number]>()
  const rows = activeRows(state.sessions)
  const pinned = rows.filter((s) => s.pinned)
  function thread(s: Snapshot['sessions'][number]) {
    return (
      <ThreadRow key={s.id} busy={disabled}>
        {' '}
        <button
          key={s.id}
          className={
            'thread ' +
            (!boardActive && !nav.bot && nav.panel !== 'inbox' && s.id === session?.id
              ? 'active'
              : '')
          }
          onClick={() => locate(s)}
          data-session-id={s.id}
          title={
            s.listProjectId
              ? s.title + ' · 工作项目 ' + state.projects.find((x) => x.id === s.projectId)?.name
              : s.title
          }
          disabled={disabled}
        >
          <span className="thread-agent" title={agentName(s.agentId)}>
            <AgentIcon id={s.agentId} size={16} />
          </span>
          <span>
            {s.pinned ? '↑ ' : ''}
            {s.listProjectId && '↗ '}
            {s.title}
          </span>
          {s.pending && <i aria-label="待处理" />}
          {s.planPausedUntil && <i title="套餐额度已用尽" aria-label="额度暂停" />}
        </button>
        <SessionMenu sidebar session={s} nav={nav} />
      </ThreadRow>
    )
  }
  return (
    <>
      <WorkbenchRail
        boardRail={boardRail}
        pinned={pinned.length > 0 && pinned.map(thread)}
        current={
          nav.panel === 'inbox'
            ? 'inbox'
            : nav.bot
              ? 'bots'
              : !boardActive && nav.drafting && !session
                ? 'new'
                : undefined
        }
        pending={pending}
        name={state.desktop?.displayName ?? 'Alex Chen'}
        busy={disabled}
        create={() => newDraft()}
        search={() => show('search')}
        inbox={() => show('inbox')}
        bots={() => {
          nav.close()
          nav.openBot(true)
        }}
        manage={() => show('projects')}
        add={pick}
        archive={() => show('space')}
        profile={() => show('profile')}
        settings={() => show('settings')}
      >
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
              <ProjectRow
                name={p.name}
                label={p.name + ' ' + p.path}
                path={p.path}
                icon={p.icon ?? p.id}
                current={
                  !boardActive && !nav.bot && project?.id === p.id && !session && !nav.drafting
                }
                expanded={expanded}
                duplicate={duplicate}
                disabled={disabled}
                toggle={() => toggle(p.id)}
                select={() => choose(p)}
                create={() => newDraft(p)}
                edit={() => edit(p)}
              />
              {expanded && rows.filter((s) => !s.pinned && listProject(s) === p.id).map(thread)}
              {expanded && (
                <HistoryTree
                  nav={nav}
                  sessions={state.sessions.filter((s) => listProject(s) === p.id)}
                />
              )}
            </div>
          )
        })}
      </WorkbenchRail>
      {editing && <ProjectName project={editing} nav={nav} back={() => edit(undefined)} />}
    </>
  )
}
