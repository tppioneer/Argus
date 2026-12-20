import type { PoolCheck, Snapshot } from '../contracts/argus.js'
export const auto = 'auto'
export const modelName = (id: string) => (id === auto ? '自动轮询' : id)
export function occupancy(state: Snapshot, id: string) {
  return state.sessions.filter((s) => s.modelId === id && s.status === 'running').length
}
export function optionsFor(state: Snapshot) {
  const { models } = state.codex
  const enabled = state.pool?.enabled ?? models
  return models.filter((id) => enabled.includes(id))
}
export function inspectPool(
  state: Snapshot,
  now = Date.now(),
): { model?: string; checks: PoolCheck[] } {
  const pool = optionsFor(state)
  const limit = state.pool?.limit ?? pool.length
  if (state.codex.status !== 'connected' || !pool.length)
    return { checks: [{ kind: 'unavailable' }] }
  if (state.sessions.filter((s) => s.automatic && s.status === 'running').length >= limit)
    return { checks: [{ kind: 'capacity', limit }] }
  const offset = pool.indexOf(state.pool?.last ?? '') + 1
  const checks: PoolCheck[] = []
  for (const model of [...pool.slice(offset), ...pool.slice(0, offset)]) {
    const until = state.pool?.retryAt?.[model]
    if (until && until > now) {
      checks.push({ kind: 'limited', model, until })
      continue
    }
    const count = occupancy(state, model)
    if (count) {
      checks.push({ kind: 'occupied', model, count })
      continue
    }
    checks.push({ kind: 'assigned', model })
    return { model, checks }
  }
  return { checks }
}
export function availableModel(state: Snapshot) {
  return inspectPool(state).model
}
export const localTime = (ms: number) => new Date(ms).toLocaleTimeString('zh-CN', { hour12: false })
export function waitingFor(checks?: PoolCheck[]) {
  const limited = checks?.filter((c) => c.kind === 'limited') ?? []
  if (limited.length)
    return '模型受限，' + localTime(Math.min(...limited.map((c) => c.until))) + ' 后重试'
  if (checks?.some((c) => c.kind === 'capacity')) return '并发名额已满'
  if (checks?.some((c) => c.kind === 'occupied')) return '候选模型均在使用'
  if (checks?.some((c) => c.kind === 'unavailable')) return '等待可用模型'
  return '等待前序任务'
}
export function modelUsage(state: Snapshot, model: string) {
  const count = occupancy(state, model)
  const until = state.pool?.retryAt?.[model]
  if (until && until > Date.now())
    return (count ? count + ' 个会话 · ' : '') + '受限至 ' + localTime(until)
  return count ? count + ' 个会话' : '空闲'
}
