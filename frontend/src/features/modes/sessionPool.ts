import { pickModel } from './poolScheduler'

export const AUTO = '自动轮询'

export type PoolAgent = { id: string; name?: string; icon?: string }
export type AssignedAgent = PoolAgent & { model: string; auto: boolean; active: number }
export type PoolSession = {
  ended?: boolean
  assignments: readonly Pick<AssignedAgent, 'id' | 'auto' | 'model'>[]
}
export type SessionModel = { name: string; active: number }
export type SessionPool = {
  models: readonly SessionModel[]
  next: SessionModel | undefined
}

// Other active sessions in the offline demo. Never count archived or idle chats.
const baseline: Record<string, Record<string, number>> = {
  codex: { 'GPT-5.4': 2, 'GPT-5.4 mini': 1 },
  zcode: { 'GLM-5.1': 1, 'GLM-4.7': 2 },
  deepseek: { 'DeepSeek V4 Pro': 1 },
  claude: { 'Claude Opus 4.6': 1 },
  gemini: { 'Gemini 3.1 Pro': 1 },
}

// One assignment per participating Agent, fixed for the lifetime of the session.
// Previews and menu navigation do not reserve capacity or advance the cursor.
// Read sessions newest first. The latest automatic choice determines the next tie.
export function sessionPool(
  agent: string,
  names: readonly string[],
  sessions: readonly PoolSession[],
): SessionPool {
  const models = names.map((name) => ({ name, active: baseline[agent]?.[name] ?? 0 }))
  let cursor = 0,
    found = false
  for (const session of sessions) {
    const assigned = session.assignments.find((a) => a.id === agent)
    if (!assigned) continue
    const index = names.indexOf(assigned.model)
    if (index === -1) continue
    if (!session.ended) models[index].active++
    if (!found && assigned.auto) {
      cursor = (index + 1) % names.length
      found = true
    }
  }
  const next = pickModel(models, cursor)
  return { models, next: models[next.index] }
}

export function resolveAssignment(
  agent: PoolAgent,
  choice: string,
  pool: SessionPool,
): AssignedAgent | null {
  const auto = choice === AUTO
  const match = auto ? pool.next : pool.models.find((m) => m.name === choice)
  if (!match) return null
  return {
    id: agent.id,
    name: agent.name,
    icon: agent.icon,
    auto,
    model: match.name,
    active: match.active,
  }
}
