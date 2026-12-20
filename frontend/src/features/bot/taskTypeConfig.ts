import codex from '@lobehub/icons-static-svg/icons/openai.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import zcode from '@lobehub/icons-static-svg/icons/zai.svg'
import openCode from '@lobehub/icons-static-svg/icons/opencode.svg'
import deepSeek from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import organization from '../modes/enterprise.svg'
import { guardrailsEnabled } from '../guardrails/config'
import { enterprise } from './guardedRoutes'
import { demoProfile, directAgents, readProfile } from '../settings/agentProfile'
export type AgentInfo = { name: string; icon: string }
export const agents: AgentInfo[] = [
  ...(guardrailsEnabled ? [{ name: enterprise, icon: organization }] : []),
  { name: 'Codex', icon: codex },
  { name: 'Claude Code', icon: claude },
  { name: 'OpenCode', icon: openCode },
  { name: 'ZCode', icon: zcode },
  { name: 'DeepSeek Harness', icon: deepSeek },
]
export const agent = (name: string) => agents.find((a) => a.name === name)

// Before the first explicit setup the Bot sample includes all its demo workers.
// OpenCode has its own pool and is not a direct connection.
export function workerModels() {
  const models = new Map<string, string[]>()
  if (guardrailsEnabled) return models
  const saved = readProfile()
  const profile = saved ?? demoProfile()
  for (const a of directAgents)
    models.set(a.name, !saved || saved.connected.includes(a.id) ? profile.prefs[a.id].models : [])
  return models
}
