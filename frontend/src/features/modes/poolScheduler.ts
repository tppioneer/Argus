/** Request timestamps and cooldown deadlines are measured in milliseconds. */
export type RateSnapshot = {
  cooldownUntil?: number
  qps?: number | null
  requests?: readonly number[]
}
export type ModelSnapshot = RateSnapshot & {
  enabled?: boolean
  active?: number
  maxActive?: number
  group?: RateSnapshot & { id: string }
}

type RateLimit = 'cooldown' | 'qps'
type SharedLimit = 'group-cooldown' | 'group-qps'
export type SkipReason = RateLimit | SharedLimit | 'disabled' | 'busy' | 'load'
export type ModelChoice = {
  /** -1 indicates that no candidate is currently available. */
  index: number
  nextCursor: number
  skipped: { index: number; reason: SkipReason }[]
}

// The caller owns the quota snapshots and records a request after a successful pick.
function rateGate(
  { cooldownUntil, qps, requests = [] }: RateSnapshot,
  now: number,
): RateLimit | undefined {
  if (cooldownUntil !== undefined && cooldownUntil > now) return 'cooldown'
  if (qps == null) return
  const count = requests.filter((t) => t > now - 1000 && t <= now).length
  if (count >= qps) return 'qps'
}

export function pickModel(
  models: readonly ModelSnapshot[],
  cursor = 0,
  now = Date.now(),
): ModelChoice {
  const size = models.length
  const skipped: ModelChoice['skipped'] = []
  if (!size) return { index: -1, nextCursor: 0, skipped }
  const start = ((cursor % size) + size) % size

  // A shared gate applies to all siblings, even when only one carries the
  // aggregate. Never add copies of the same group's history together.
  const blocked = new Map<string, SharedLimit>()
  for (const { group } of models) {
    if (!group) continue
    const gate = rateGate(group, now)
    if (gate && blocked.get(group.id) !== 'group-cooldown') {
      blocked.set(group.id, gate === 'qps' ? 'group-qps' : 'group-cooldown')
    }
  }

  // Traverse in rotation order so equal loads use the last assignment as
  // the tie-break. Occupancy is a session count, independent of request rate.
  let best = -1
  let minimum = Infinity
  let beforeBest = 0
  for (let offset = 0; offset < size; offset++) {
    const index = (start + offset) % size
    const model = models[index]
    const reason =
      model.enabled === false
        ? 'disabled'
        : rateGate(model, now) ||
          (model.group && blocked.get(model.group.id)) ||
          (model.maxActive !== undefined && (model.active ?? 0) >= model.maxActive && 'busy')
    if (!reason && (model.active ?? 0) < minimum) {
      best = index
      minimum = model.active ?? 0
      beforeBest = skipped.length
      if (minimum === 0) break
    }
    skipped.push({ index, reason: reason || 'load' })
  }
  if (best < 0) return { index: -1, nextCursor: start, skipped }
  return { index: best, nextCursor: (best + 1) % size, skipped: skipped.slice(0, beforeBest) }
}
