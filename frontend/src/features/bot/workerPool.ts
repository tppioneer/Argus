import { defaultTaskLimit } from './botPreferences'
import { routeFor } from '../guardrails/catalog'
import { readPool, type PoolSettings } from '../modes/poolPreferences'
import { pickModel } from '../modes/poolScheduler'
import { sessionPool } from '../modes/sessionPool'
import type { Session } from './dispatch'
import { projects } from './hostPlan'
import { workerConnection } from './guardedRoutes'

export function running(row: Session) {
  return row.phase === 'analysis' || row.phase === 'fix'
}

// Only executing tasks reserve slots. Keep the assignment order separately from
// creation order: project confirmation can start an older task after a newer one.
function resolve(row: Session, sessions: Session[], pool: PoolSettings) {
  const peers = sessions.filter((s) => s.worker === row.worker && s.model)
  const active = peers.filter(running)
  const last = peers.filter((s) => s.assignment).sort((a, b) => b.assignment! - a.assignment!)
  if (row.worker === 'OpenCode') {
    const candidates = pool.config.map((m) => ({
      ...m,
      enabled: m.enabled && (!row.model || row.model === m.name),
      active: active.filter((r) => r.model === m.name).length,
    }))
    const previous = last.find((r) => candidates.some((m) => m.name === r.model))
    const cursor = candidates.findIndex((m) => m.name === previous?.model) + 1
    const { index } = pickModel(candidates, cursor)
    return candidates[index]?.name ?? ''
  }

  // Standalone providers have their own model lists, independent of OpenCode.
  const connection = workerConnection(row.worker)
  if (!connection) return ''
  const { id, models } = connection
  if (row.model)
    return (!row.models || row.models.includes(row.model)) && routeFor(id, row.model).available
      ? row.model
      : ''
  const names = (row.models ?? models).filter((name) => routeFor(id, name).available)
  const history = [...last, ...active.filter((s) => !s.assignment)].map((s) => ({
    ended: !running(s),
    assignments: [{ id, model: s.model, auto: !!s.assignment }],
  }))
  return sessionPool(id, names, history).next?.name ?? ''
}

// The managed dispatcher makes its own policy decision. This queue only handles
// regular work. Releasing a slot starts the next eligible task, never a full batch.
export function schedule(
  before: Session[],
  after: Session[],
  pool: PoolSettings = readPool(),
  taskLimits?: ReadonlyMap<string, number>,
): Session[] {
  const pending = after.map((row, index): Session => {
    if (row.scope || (row.phase !== 'analysis' && row.phase !== 'fix')) return row
    const old = before[index]
    if (old && old.sessionId === row.sessionId && running(old)) return row
    return { ...row, phase: 'queued', waitingFor: row.phase }
  })
  let sequence = pending.reduce((last, row) => Math.max(last, row.assignment ?? 0), 0)
  for (const [index, row] of pending.entries()) {
    if (row.scope || row.phase !== 'queued' || !row.waitingFor) continue
    if (
      row.botId &&
      pending.filter((s) => s.botId === row.botId && running(s)).length >=
        (taskLimits?.get(row.botId) ?? defaultTaskLimit)
    ) {
      pending[index] = { ...row, waitingForBot: true }
      continue
    }
    const model = resolve(row, pending, pool)
    const { waitingForBot: wasFull, ...candidate } = row
    if (!model) {
      if (wasFull) pending[index] = candidate
      continue
    }
    const { waitingFor, ...rest } = candidate
    // Allocate on write admission so a second task never needs to move the first.
    const project = projects.find((p) => p.id === row.projectId)
    if (waitingFor === 'fix' && project && !row.worktree) {
      const key = row.sessionId.toLowerCase()
      rest.worktree = {
        branch: 'fix/' + key,
        path: ['D:', 'Argus', 'worktrees', project.dir, key].join('\\'),
      }
    }
    pending[index] = {
      ...rest,
      phase: row.waitingFor,
      model,
      assignment: row.assignment ?? ++sequence,
    }
  }
  return pending
}
