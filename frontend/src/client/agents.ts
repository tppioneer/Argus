import type { Session, Snapshot } from '../contracts/argus.js'
export type Agent = Session['agentId']
export const secondModel = 'DeepSeek V3.2'
export const agentName = (agent: Agent) => (agent === 'opencode' ? 'OpenCode' : 'Codex')
export const agentFor = (model: string): Agent => (model === secondModel ? 'opencode' : 'codex')
export function allModels(state: Snapshot) {
  return state.openCode ? [...state.codex.models, secondModel] : state.codex.models
}
export function activeRows(sessions: Session[]) {
  return sessions
    .filter((s) => !s.history && !s.archived)
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
}
