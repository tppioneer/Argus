import type { Session, Snapshot } from '../contracts/argus.js'
export type Agent = Session['agentId']
export const secondModel = 'DeepSeek V3.2'
export const agentName = (agent: Agent) => (agent === 'opencode' ? 'OpenCode' : 'Codex')
export const openCodeModels = [secondModel, 'Claude Sonnet 4.6', 'Gemini 3.1 Pro']
export const automaticModel = (agent: Agent) => (agent === 'opencode' ? 'auto:opencode' : 'auto')
export const isAutomatic = (id: string) => id === 'auto' || id === 'auto:opencode'
export const agentFor = (model: string): Agent =>
  model === 'auto:opencode' || openCodeModels.includes(model) ? 'opencode' : 'codex'
export function modelsFor(state: Snapshot, agent: Agent) {
  return agent === 'codex' ? state.codex.models : state.openCode ? openCodeModels : []
}
export function allModels(state: Snapshot) {
  return [...state.codex.models, ...modelsFor(state, 'opencode')]
}
export function activeRows(sessions: Session[]) {
  return sessions
    .filter((s) => !s.history && !s.archived)
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
}
