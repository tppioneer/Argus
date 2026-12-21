import type { PoolCheck, Snapshot } from '../contracts/argus.js'
import { agentFor, isAutomatic, modelsFor, type Agent } from './agents.js'
export function poolFor(state: Snapshot, agent: Agent) {
  return agent === 'codex' ? state.pool : state.openCode?.pool
}
export function nextRecovery(state: Snapshot) {
  return Math.min(
    state.sessions.reduce((next, s) => Math.min(next, s.planPausedUntil ?? Infinity), Infinity),
    ...Object.values(state.pool?.retryAt ?? {}),
    ...Object.values(state.openCode?.pool?.retryAt ?? {}),
  )
}
export const modelName = (id: string) => (isAutomatic(id) ? '自动轮询' : id)
export function occupancy(state: Snapshot, id: string) {
  return state.sessions.filter((s) => s.modelId === id && s.status === 'running').length
}
export function optionsFor(state: Snapshot, agent: Agent = 'codex') {
  const models = modelsFor(state, agent)
  const enabled = poolFor(state, agent)?.enabled ?? models
  return models.filter((id) => enabled.includes(id))
}
export function inspectPool(
  state: Snapshot,
  now = Date.now(),
  agent: Agent = 'codex',
): { model?: string; checks: PoolCheck[] } {
  const config = poolFor(state, agent)
  const pool = optionsFor(state, agent)
  const limit = config?.limit ?? pool.length
  if (state.codex.status !== 'connected' || !pool.length)
    return { checks: [{ kind: 'unavailable' }] }
  if (
    state.sessions.filter((s) => s.agentId === agent && s.automatic && s.status === 'running')
      .length >= limit
  )
    return { checks: [{ kind: 'capacity', limit }] }
  const offset = pool.indexOf(config?.last ?? '') + 1
  const checks: PoolCheck[] = []
  for (const model of [...pool.slice(offset), ...pool.slice(0, offset)]) {
    const until = config?.retryAt?.[model]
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
  const until = poolFor(state, agentFor(model))?.retryAt?.[model]
  if (until && until > Date.now())
    return (count ? count + ' 个会话 · ' : '') + '受限至 ' + localTime(until)
  return count ? count + ' 个会话' : '空闲'
}
