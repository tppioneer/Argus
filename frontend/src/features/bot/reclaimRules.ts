// Prototype only. All inputs are snapshots, never filesystem or Git handles.
export interface WorktreeSnapshot {
  id: string
  status: string
  owner: string
  path: string
  branch: string
  primary: boolean
  locked: boolean
  verified: boolean
  merged: boolean
  changes: number
  untracked: number
  ignored: number
  cleaned: boolean
  archived: boolean
  sizeMB: number
}
export interface CleanupResult<T extends WorktreeSnapshot> {
  rows: T[]
  freedMB: number
  cleanedIds: string[]
  skippedIds: string[]
}
const counts = ['changes', 'untracked', 'ignored'] as const
const present = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0
const pathKey = (path: unknown) =>
  present(path)
    ? path
        .trim()
        .replace(/[\\/]+/g, '/')
        .replace(/\/$/, '')
        .toLowerCase()
    : ''

export function keepReason(row: WorktreeSnapshot, allRows: readonly WorktreeSnapshot[]) {
  if (row.cleaned) return 'cleaned'
  if (row.primary) return 'primary'
  if (row.status === 'running') return 'running'
  if (row.status !== 'done') return 'pending'
  if (row.owner === 'external') return 'external'

  const path = pathKey(row.path)
  if (
    row.verified !== true ||
    row.owner !== 'argus' ||
    row.id == null ||
    row.id === '' ||
    allRows.filter((r) => r.id === row.id).length > 1 ||
    !path ||
    path.split('/').some((p) => p === '.' || p === '..') ||
    !present(row.branch) ||
    row.primary !== false ||
    row.cleaned !== false ||
    typeof row.locked !== 'boolean' ||
    typeof row.merged !== 'boolean' ||
    !Number.isFinite(row.sizeMB) ||
    row.sizeMB < 0 ||
    counts.some((k) => !Number.isSafeInteger(row[k]) || row[k] < 0)
  )
    return 'unknown'

  if (row.locked) return 'locked'
  if (allRows.some((r) => r.id !== row.id && !r.cleaned && pathKey(r.path) === path))
    return 'shared'
  if (row.changes) return 'changes'
  if (row.untracked) return 'untracked'
  if (row.ignored) return 'ignored'
  if (!row.merged) return 'unmerged'
  return null
}

export type KeepReason = ReturnType<typeof keepReason>

export function applyCleanup<T extends WorktreeSnapshot>(
  rows: readonly T[],
  ids: readonly string[],
): CleanupResult<T> {
  const byId = new Map(rows.map((row) => [row.id, row]))
  const cleaned = new Set<string>()
  const skippedIds: string[] = []
  let freedMB = 0
  // Evaluate every selection against the same latest snapshot, even for archived peers.
  for (const id of new Set(ids)) {
    const row = byId.get(id)
    if (!row || keepReason(row, rows)) {
      skippedIds.push(id)
    } else {
      cleaned.add(id)
      freedMB += row.sizeMB
    }
  }
  return {
    rows: rows.map((row) =>
      cleaned.has(row.id) ? { ...row, cleaned: true, archived: true } : row,
    ),
    freedMB,
    cleanedIds: [...cleaned],
    skippedIds,
  }
}
