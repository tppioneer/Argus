import type { Message, OriginView, Project, Session, Snapshot } from '../contracts/argus.js'
import { repairs } from './results.js'

// Existing messages are append-only, except for the growing tail of a streamed reply.
// Skip the empty placeholder that immediate guidance may replace.
export function captureOrigin(
  source: Session,
  project: Project,
  reportId?: string,
): OriginView | undefined {
  const last = [...source.messages].reverse().find((m) => m.text.length > 0)
  if (!last) return
  const repair =
    reportId &&
    repairs(source, project).find((item) => item.report.id === reportId && item.changes.length)
  return {
    title: source.title,
    threadId: source.threadId,
    modelId: source.modelId,
    lastMessageId: last.id,
    visibleChars: last.text.length,
    ...(repair
      ? {
          repair: {
            turnId: repair.turnId,
            reportId: repair.report.id,
            status: repair.status,
            verification: structuredClone(repair.verification),
          },
        }
      : {}),
  }
}

export function readOrigin(state: Snapshot, target: Session, receipt: Message) {
  const { transfer, originView: marker } = receipt
  if (!transfer || !marker) return
  const source = state.sessions.find(
    (s) =>
      s.id === transfer.from &&
      s.projectId === target.projectId &&
      s.threadId === marker.threadId &&
      s.agentId === transfer.agentId,
  )
  if (!source) return
  const end = source.messages.findIndex((m) => m.id === marker.lastMessageId)
  if (end < 0) return
  const messages = source.messages.slice(0, end + 1).map((m, i) => ({
    id: m.id,
    role: m.role,
    text: i === end ? m.text.slice(0, marker.visibleChars) : m.text,
    answered: !!m.answer,
  }))
  const project = source.workspace ?? state.projects.find((p) => p.id === source.projectId)
  const { repair } = marker
  const match =
    project &&
    repair &&
    repairs(source, project).find(
      (item) => item.turnId === repair.turnId && item.report.id === repair.reportId,
    )
  const result =
    match && repair
      ? { ...match, status: repair.status, verification: repair.verification }
      : undefined
  return { marker, transfer, messages, result }
}
export type OriginRecord = NonNullable<ReturnType<typeof readOrigin>>
