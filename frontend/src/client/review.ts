import type { Command, Pending, Project, Session } from '../contracts/argus.js'

export type Proposal = Extract<Pending, { kind: 'proposal' }>
export function reportFor(source: Session, p: Proposal) {
  const r = source.reports.at(-1)
  if (
    !r ||
    source.status !== 'waiting' ||
    source.id !== p.sessionId ||
    source.turnId !== p.turnId ||
    r.id !== p.reportId ||
    r.version !== p.reportVersion ||
    r.baseRevision !== p.baseRevision ||
    r.projectId !== source.projectId ||
    r.sessionId !== source.id ||
    r.threadId !== source.threadId ||
    r.turnId !== p.turnId ||
    !r.files.length
  )
    return
  return r
}

export function proposalCommand(
  session: Session,
  project: Project,
  request: Proposal,
  decision: 'approve' | 'reject',
  commandId: string,
): Command | null {
  const r = reportFor(session, request)
  if (
    !r ||
    project.id !== r.projectId ||
    (decision === 'approve' && project.baseRevision !== r.baseRevision)
  )
    return null
  const { sessionId, turnId, requestId, revision, reportId, reportVersion, baseRevision } = request
  return {
    type: 'decideProposal',
    commandId,
    sessionId,
    turnId,
    requestId,
    revision,
    reportId,
    reportVersion,
    baseRevision,
    decision,
    files: [...r.files],
  }
}
