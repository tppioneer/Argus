import { agents, byRecency, projects as projectNames, type Thread } from '../history/threads'
import { historyProject, type Project, type Session } from './store'

// The Windows chat and history demos use separate fixture IDs. Never join by
// title or icon. Both are editable, and two agents can report the same title.
const shared: ReadonlyMap<string, number> = new Map([
  ['s0', 0],
  ['s1', 1],
  ['s2', 2],
  ['s3', 17],
  ['s4', 18],
  ['s5', 20],
  ['s7', 21],
])
const sharedIds = new Set(shared.values())

export function linkedThread(source: readonly Thread[], session: Session) {
  const id = shared.get(session.id)
  return source.find((row) => row.id === id)
}

export function importedResults(
  source: readonly Thread[],
  projects: readonly Project[],
  query: string,
) {
  const needle = query.trim().toLowerCase()
  const available = new Set(projects.map((p) => historyProject(p.id)))
  const matching = source.filter(
    (row) =>
      available.has(row.p) &&
      [row.title, agents[row.a], projectNames[row.p], row.branch, row.msg, ...(row.replies ?? [])]
        .join(' ')
        .toLowerCase()
        .includes(needle),
  )
  return {
    active: matching.filter((row) => !row.hist && !sharedIds.has(row.id)).sort(byRecency()),
    past: matching.filter((row) => row.hist).sort(byRecency()),
  }
}
