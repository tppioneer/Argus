// Provider responses are recorded outside the scheduler. They never change eligibility.
export type ModelSnapshot = { enabled?: boolean; active?: number }
export type SkipReason = 'disabled' | 'load'
export type ModelChoice = {
  /** -1 indicates that no candidate is currently available. */
  index: number
  nextCursor: number
  skipped: { index: number; reason: SkipReason }[]
}

export function pickModel(
  models: readonly ModelSnapshot[],
  cursor = 0,
  _now?: number,
): ModelChoice {
  const size = models.length
  const skipped: ModelChoice['skipped'] = []
  if (!size) return { index: -1, nextCursor: 0, skipped }
  const start = ((cursor % size) + size) % size

  // Traverse in rotation order so equal loads use the last assignment as
  // the tie-break. Occupancy is a session count, independent of request rate.
  let best = -1
  let minimum = Infinity
  let beforeBest = 0
  for (let offset = 0; offset < size; offset++) {
    const index = (start + offset) % size
    const model = models[index]
    const reason = model.enabled === false ? 'disabled' : undefined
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
