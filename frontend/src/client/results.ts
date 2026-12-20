import type { Change, Outcome, Project, Report, Session, Verification } from '../contracts/argus.js'

export type Repair = {
  report: Report
  turnId: string
  status: Outcome['status'] | 'waiting'
  changes: Change[]
  verification: Verification
}
export function repairs(session: Session, project: Project): Repair[] {
  const reports = session.reports.filter(
    (r) =>
      r.projectId === project.id &&
      project.id === session.projectId &&
      r.sessionId === session.id &&
      r.threadId === session.threadId,
  )
  const history: Repair[] = []
  for (const item of session.outcomes) {
    const report = reports.find(
      (r) =>
        r.id === item.reportId &&
        r.version === item.reportVersion &&
        r.baseRevision === item.baseRevision,
    )
    if (report) history.push({ ...item, report })
  }
  const report = reports.at(-1)
  if (
    session.phase === 'repair' &&
    session.pending?.kind === 'command' &&
    session.pending.turnId === session.turnId &&
    session.pending.sessionId === session.id &&
    report &&
    !history.some((h) => h.turnId === session.turnId)
  ) {
    history.push({
      report,
      turnId: session.turnId,
      status: 'waiting',
      changes: session.changes,
      verification: session.verification,
    })
  }
  return history.reverse()
}
export function fileIn(result: Repair, path: string) {
  const matches = result.changes.filter((c) => c.path === path)
  return matches.length === 1 ? matches[0] : undefined
}
export const verificationText = { passed: '测试通过', failed: '测试失败', notRun: '测试未运行' }

export const lines = (text: string) => (text ? text.split(/\r?\n/) : [])
type Edit = { kind: 'same' | 'added' | 'removed'; text: string; old?: number; next?: number }
// Align the short Mock snippets on their longest common subsequence.
export function lineDiff(change: Change): Edit[] {
  const old = lines(change.before),
    next = lines(change.after)
  const cells = Array.from({ length: old.length + 1 }, () => new Uint32Array(next.length + 1))
  for (let a = old.length - 1; a >= 0; a--) {
    for (let b = next.length - 1; b >= 0; b--) {
      cells[a]![b] =
        old[a] === next[b]
          ? cells[a + 1]![b + 1]! + 1
          : Math.max(cells[a + 1]![b]!, cells[a]![b + 1]!)
    }
  }
  const rows: Edit[] = []
  let a = 0,
    b = 0
  while (a < old.length || b < next.length) {
    if (old[a] === next[b]) rows.push({ kind: 'same', text: old[a]!, old: ++a, next: ++b })
    else if (b === next.length || (a < old.length && cells[a + 1]![b]! >= cells[a]![b + 1]!))
      rows.push({ kind: 'removed', text: old[a]!, old: ++a })
    else rows.push({ kind: 'added', text: next[b]!, next: ++b })
  }
  return rows
}
