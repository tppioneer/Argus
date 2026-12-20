import { extras, templates, type Model } from './replay'

export type PoolSettings = { config: Model[]; limit: number }

const key = 'argus.settings.opencode.pool.v1'
const catalog = new Map([...templates, ...extras].map((m) => [m.id, m]))

// Restore only selections. Model metadata and limits always come from the catalog.
function validate(input: unknown): PoolSettings | undefined {
  if (!input || typeof input !== 'object' || !('limit' in input) || !('config' in input)) return
  const { config, limit } = input
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > 8) return
  if (!Array.isArray(config) || config.length > catalog.size) return
  const rows: Model[] = []
  const seen = new Set<string>()
  for (const row of config) {
    const model = catalog.get(row?.id)
    if (!model || seen.has(model.id) || typeof row.enabled !== 'boolean') return
    rows.push({ ...model, enabled: row.enabled })
    seen.add(model.id)
  }
  if (!rows.some((m) => m.enabled)) return
  return { config: rows, limit }
}

export function defaultPool(): PoolSettings {
  return { config: templates.map((m) => ({ ...m })), limit: 4 }
}

export function readPool(): PoolSettings {
  try {
    return validate(JSON.parse(localStorage.getItem(key) ?? 'null')) ?? defaultPool()
  } catch {
    return defaultPool()
  }
}

export function writePool(value: PoolSettings): void {
  const normal = validate(value)
  if (!normal) return
  const config = normal.config.map(({ id, enabled }) => ({ id, enabled }))
  try {
    localStorage.setItem(key, JSON.stringify({ config, limit: normal.limit }))
  } catch {
    // Browser storage can be unavailable in an isolated desktop preview.
  }
}
