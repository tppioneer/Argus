import type { RequestRef, Snapshot } from '../contracts/argus.js'
import { relayResult } from './relay.js'

export const requestKey = (p: RequestRef) =>
  JSON.stringify([p.sessionId, p.turnId, p.requestId, p.revision])

export function backgroundDecisions(state: Snapshot, current?: string) {
  return state.sessions.flatMap((s) => (s.id !== current && s.pending ? [s.pending] : []))
}

// A whole batch must be waiting. A queued or still-running task can still make progress.
export function blockedDecisions(state: Snapshot, current?: string) {
  const keys = new Set<string>()
  for (const batch of state.relay?.batches ?? []) {
    const waiting: string[] = []
    const blocked = batch.items.every((item) => {
      if (!item.projectId) return true
      const { session, report, result, decision } = relayResult(state, item)
      if (
        result ||
        decision?.value === 'reject' ||
        session?.status === 'stopped' ||
        session?.status === 'failed'
      )
        return true
      if (!session?.pending || session.id === current) return false
      if (session.pending.kind === 'proposal' && session.pending.reportId !== report?.id)
        return false
      if (
        session.pending.kind === 'command' &&
        (decision?.value !== 'approve' || report?.id !== session.reports.at(-1)?.id)
      )
        return false
      if (session.pending.kind === 'question' && session.turnId !== item.analysisTurnId)
        return false
      waiting.push(requestKey(session.pending))
      return true
    })
    if (blocked && waiting.length >= 2) for (const key of waiting) keys.add(key)
  }
  return keys
}
