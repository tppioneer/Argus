import type { Agent, Profile } from '../modes/types'
import { assignments as enterpriseRoutes } from '../guardrails/catalog'
import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import zai from '@lobehub/icons-static-svg/icons/zai.svg'
import deepseek from '@lobehub/icons-static-svg/icons/deepseek-color.svg'
import claude from '@lobehub/icons-static-svg/icons/claude-color.svg'
import enterprise from '../modes/enterprise.svg'
import { guardrailsEnabled } from '../guardrails/config'

const enterpriseAgent: Agent = {
  id: 'enterprise',
  name: '企业 Agent',
  vendor: '内部平台',
  icon: enterprise,
  tint: '#edf5ff',
  models: enterpriseRoutes.map((r) => r.name),
}
export const directAgents: Agent[] = [
  ...(guardrailsEnabled ? [enterpriseAgent] : []),
  {
    id: 'codex',
    name: 'Codex',
    vendor: 'OpenAI',
    icon: openai,
    tint: '#f0f2f6',
    models: ['GPT-5.4', 'GPT-5.3-Codex', 'GPT-5.4 mini'],
  },
  {
    id: 'zcode',
    name: 'ZCode',
    vendor: 'Z.ai',
    icon: zai,
    tint: '#f0f2f6',
    models: ['GLM-5.1', 'GLM-5', 'GLM-4.7', 'GLM-4.5-Air'],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek Harness',
    vendor: 'DeepSeek',
    icon: deepseek,
    tint: '#eaf1ff',
    models: ['DeepSeek V4 Pro', 'DeepSeek V4 Flash'],
  },
  {
    id: 'claude',
    name: 'Claude Code',
    vendor: 'Anthropic',
    icon: claude,
    tint: '#fff0e9',
    models: ['Claude Sonnet 4.6', 'Claude Opus 4.6', 'Claude Haiku 4.5'],
  },
]
const key = 'argus.direct.selection.focus-example.v2'
export const catalogById = Object.fromEntries(directAgents.map((a) => [a.id, a]))
export const preset = (a: Agent) => ({ models: a.models, main: a.models[0] })
export const standard = (agents = directAgents) =>
  Object.fromEntries(agents.map((a) => [a.id, preset(a)]))
export function demoProfile(): Profile {
  const prefs = standard()
  prefs.zcode = { models: catalogById.zcode.models.slice(0, 3), main: 'GLM-5' }
  const connected = ['codex', 'zcode', 'deepseek']
  if (guardrailsEnabled) connected.unshift(enterpriseAgent.id)
  return { connected, defaultId: connected[0], logged: false, prefs }
}

export const extraKey = 'argus.settings.preview.v1'
export function defaultRoute(): 'auto' | 'fixed' {
  try {
    return JSON.parse(localStorage.getItem(extraKey) ?? 'null')?.route === '使用默认模型'
      ? 'fixed'
      : 'auto'
  } catch {
    return 'auto'
  }
}

// Only the connected identifiers and model preferences are user editable.
// Deployment identities and available routes come from the trusted demo catalog.
export function readProfile(): Profile | null {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null') as Profile | null
    if (!stored || !Array.isArray(stored.connected) || !stored.prefs) return null
    const connected = [...new Set(stored.connected.filter((id) => Object.hasOwn(catalogById, id)))]
    const prefs = standard()
    for (const a of directAgents) {
      const raw = stored.prefs[a.id]
      if (!raw || !Array.isArray(raw.models)) continue
      const models = a.models.filter((m) => raw.models.includes(m))
      if (models.length)
        prefs[a.id] = { models, main: models.includes(raw.main) ? raw.main : models[0] }
    }
    const defaultId =
      stored.defaultId && connected.includes(stored.defaultId)
        ? stored.defaultId
        : (connected[0] ?? null)
    const historyScope = !connected.includes('codex')
      ? 'off'
      : stored.historyScope === 'all' || stored.historyScope === 'off'
        ? stored.historyScope
        : 'projects'
    return { connected, defaultId, logged: stored.logged === true, prefs, historyScope }
  } catch {
    return null
  }
}

export function saveProfile(profile: Profile): void {
  localStorage.setItem(key, JSON.stringify(profile))
}
