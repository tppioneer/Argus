import { listProject } from '../client/catalog.js'
import { activeRows } from '../client/agents.js'
import { AgentIcon } from './Agent.js'
import { HistoryTree } from './Library.js'
import { WorkbenchRail, ProjectRow } from './WorkbenchRail.js'

import type { Snapshot } from '../contracts/argus.js'
import type { Navigation } from './useNavigation.js'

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
    <WorkbenchRail
      current={
        nav.panel === 'inbox'
          ? 'inbox'
          : nav.bot
            ? 'bots'
            : nav.drafting && !session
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
              current={!nav.bot && project?.id === p.id && !session && !nav.drafting}
              expanded={expanded}
              duplicate={duplicate}
              disabled={disabled}
              toggle={() => toggle(p.id)}
              select={() => choose(p)}
              create={() => newDraft(p)}
            />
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
    </WorkbenchRail>
  )
}
