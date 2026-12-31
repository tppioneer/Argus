import { HelperRow, type HelperRail } from './ProjectAssistant.js'
import { RailState } from './RailState.js'
import { RailProject } from './RailProject.js'
import { useState } from 'react'
import { ProjectName } from './ProjectCatalog.js'
import { SessionMenu } from './SessionMenu.js'
import { agentName } from '../client/agents.js'
import { listProject } from '../client/catalog.js'
import { activeRows } from '../client/agents.js'
import { AgentIcon } from './Agent.js'
import { HistoryTree } from './Library.js'
import { WorkbenchRail, ThreadRow } from './WorkbenchRail.js'

import type { Snapshot } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'

export function Sidebar({
  rail,
  boardRail,
  boardActive,
  state,
  nav,
}: {
  rail: HelperRail
  boardRail: React.ReactNode
  boardActive: boolean
  state: Snapshot
  nav: Navigation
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
          <RailState
            state={s.status}
            pending={
              s.pending ? (s.pending.kind === 'question' ? 'reply' : 'permission') : undefined
            }
            count={s.queue?.length}
            completion={s.status === 'completed' ? s.id : undefined}
          />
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
              : nav.panel === 'space'
                ? 'archive'
                : undefined
        }
        compact={nav.prefs.sidebarCollapsed}
        pending={state.sessions.flatMap((s) =>
          s.pending
            ? [
                {
                  id: s.pending.requestId,
                  title: s.title,
                  project: state.projects.find((p) => p.id === s.projectId)?.name || '',
                  agent: s.agentId,
                  summary:
                    s.pending.kind === 'question'
                      ? s.pending.prompt
                      : s.pending.kind === 'command'
                        ? '等待命令许可'
                        : '等待方案审批',
                  visit: () => locate(s),
                },
              ]
            : [],
        )}
        name={state.desktop?.displayName ?? 'Alex Chen'}
        busy={disabled}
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
            <RailProject
              assistant={<HelperRow rail={rail} id={p.id} />}
              key={p.id}
              context={p.id === project?.id}
              drafting={
                !boardActive && !nav.bot && nav.drafting && !session && project?.id === p.id
              }
              items={rows.filter((s) => !s.pinned && listProject(s) === p.id)}
              render={thread}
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
            >
              {expanded && (
                <HistoryTree
                  nav={nav}
                  sessions={state.sessions.filter((s) => listProject(s) === p.id)}
                />
              )}
            </RailProject>
          )
        })}
      </WorkbenchRail>
      {editing && <ProjectName project={editing} nav={nav} back={() => edit(undefined)} />}
    </>
  )
}
