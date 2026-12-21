import type { Project, Session, Snapshot } from '../contracts/argus.js'
import { agentName } from './agents.js'

export type Match = {
  project: Project
  session: Session
  duplicate: boolean
  sameTitle?: boolean
  excerpt?: string
}
export function searchSessions(state: Pick<Snapshot, 'projects' | 'sessions'>, query: string) {
  const term = query.trim().toLowerCase()
  const matches = (text: string) => text.toLowerCase().includes(term)
  const groups: Record<'current' | 'history' | 'archive', Match[]> = {
    current: [],
    history: [],
    archive: [],
  }
  const projects = new Map(state.projects.map((p) => [p.id, p]))
  const counts = new Map<string, number>()
  for (const p of state.projects) counts.set(p.name, (counts.get(p.name) ?? 0) + 1)
  const first = new Map<string, Match>()
  for (const session of state.sessions) {
    const project = projects.get(session.projectId)
    if (!project) continue
    const hit: Match = { project, session, duplicate: counts.get(project.name)! > 1 }
    if (![project.name, project.path, session.title, agentName(session.agentId)].some(matches)) {
      const body = [
        session.archivedBranch ?? session.workspace?.branch ?? project.branch,
        ...session.messages.map((m) => m.text),
        ...session.reports.flatMap((r) => [r.path, r.markdown]),
      ].find(matches)
      if (!body) continue
      const start = Math.max(0, body.toLowerCase().indexOf(term) - 16)
      hit.excerpt = (start ? '…' : '') + body.slice(start, start + 75).replace(/\s+/g, ' ')
    }
    const group = session.archived ? 'archive' : session.history ? 'history' : 'current'
    const key = JSON.stringify([group, project.id, session.agentId, session.title])
    const previous = first.get(key)
    if (previous) {
      previous.sameTitle = true
      hit.sameTitle = true
    } else first.set(key, hit)
    groups[group].push(hit)
  }
  return groups
}
