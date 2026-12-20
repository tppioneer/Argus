import {
  agents,
  byRecency,
  shared,
  projects as projectNames,
  type Thread,
} from '../history/threads'
import type { Project, Session } from './store'
import { catalog } from '../history/workspaces'

const sharedIds = new Set(shared.values())

export function linkedThread(source: readonly Thread[], session: Session) {
  const id = shared.get(session.id)
  return source.find((row) => row.id === id || row.workbenchId === session.id)
}

export function importedResults(
  source: readonly Thread[],
  projects: readonly Project[],
  query: string,
) {
  const needle = query.trim().toLowerCase()
  const available = new Set(projects.map((p) => catalog.index(p.id)))
  const matching = source.filter(
    (row) =>
      !row.inactive &&
      available.has(row.p) &&
      [row.title, agents[row.a], projectNames[row.p], row.branch, row.msg, ...(row.replies ?? [])]
        .join(' ')
        .toLowerCase()
        .includes(needle),
  )
  return {
    active: matching
      .filter((row) => !row.hist && !row.workbenchId && !sharedIds.has(row.id))
      .sort(byRecency()),
    past: matching.filter((row) => row.hist).sort(byRecency()),
  }
}
