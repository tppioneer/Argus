import type { Snapshot } from '../contracts/argus.js'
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
export function availableModel(state: Snapshot) {
  const pool = optionsFor(state)
  const limit = state.pool?.limit ?? pool.length
  if (
    state.codex.status !== 'connected' ||
    state.sessions.filter((s) => s.automatic && s.status === 'running').length >= limit
  )
    return
  const offset = pool.indexOf(state.pool?.last ?? '') + 1
  return [...pool.slice(offset), ...pool.slice(0, offset)].find((id) => occupancy(state, id) === 0)
}
