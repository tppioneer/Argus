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
  decision: 'approve' | 'reject' | { note: string },
  commandId: string,
): Command | null {
  const r = reportFor(session, request)
  if (
    !r ||
    project.id !== r.projectId ||
    (decision !== 'reject' && project.baseRevision !== r.baseRevision)
  )
    return null
  const { sessionId, turnId, requestId, revision, reportId, reportVersion, baseRevision } = request
  const scope = {
    commandId,
    sessionId,
    turnId,
    requestId,
    revision,
    reportId,
    reportVersion,
    baseRevision,
    files: [...r.files],
  }
  if (typeof decision === 'object') {
    const note = decision.note.trim()
    return note ? { type: 'revisePlan', ...scope, note } : null
  }
  return { type: 'decideProposal', ...scope, decision }
}

export type Permission = Extract<Pending, { kind: 'command' }>
export function permissionCommand(
  source: Session,
  request: Permission,
  decision: 'allowOnce' | 'deny',
  commandId: string,
): Command | null {
  const current = source.pending
  const { sessionId, turnId, requestId, revision, command, cwd } = request
  if (
    current?.kind !== 'command' ||
    source.status !== 'waiting' ||
    source.phase !== 'repair' ||
    source.id !== sessionId ||
    source.turnId !== turnId ||
    current.requestId !== requestId ||
    current.revision !== revision ||
    current.command !== command ||
    current.cwd !== cwd
  )
    return null
  return {
    type: 'decideCommand',
    commandId,
    sessionId,
    turnId,
    requestId,
    revision,
    decision,
    command,
    cwd,
  }
}
