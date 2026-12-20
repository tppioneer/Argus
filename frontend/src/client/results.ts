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
