import { combine, evaluate, type Policy, type Route, type Scope } from './policy'

// Fixtures only. No path, model name, or Agent name establishes trust.
export const repos = [
  { name: 'Orbit Web', id: 'code.example.com#1014', slug: 'web/orbit-web' },
  { name: 'Nova API', id: 'code.example.com#1027', slug: 'platform/nova-api' },
  { name: 'Atlas Docs', id: 'code.example.com#1188', slug: 'docs/atlas-docs' },
  { name: 'Pixel Kit', id: '', slug: 'D:\\Projects\\pixel-kit' },
]
export const plainDirectory = { name: 'Scratch', id: '', slug: 'D:\\Notes\\scratch' }
export const workspaces = [...repos, plainDirectory]
export const managed: Policy = { allowedIds: [repos[0].id, repos[2].id], current: true }
export function source(index: number): Scope {
  if (workspaces[index] === plainDirectory) return { repoIds: [], nonGit: true }
  const id = repos[index]?.id
  return id ? { repoIds: [id] } : { repoIds: [], unverified: true }
}
export function sources(indices: number[]): Scope {
  return combine(...indices.map(source))
}
export function permitted(index: number, policy: Policy) {
  return evaluate(source(index), policy) === 'allowed'
}
export const reports = [
  { name: '登录超时分析.md', p: 1 },
  { name: '登录页交互.md', p: 0 },
  { name: '本地排查记录.md', p: 3 },
]
export const assignments = [
  { id: 'local-a', name: 'Qwen3-Coder', zone: 'internal', active: 1, available: true },
  { id: 'local-b', name: 'DeepSeek V3.2', zone: 'internal', active: 2, available: true },
  { id: 'open-gpt', name: 'GPT-5.4', zone: 'external', active: 0, available: true },
  { id: 'open-claude', name: 'Claude Sonnet 4.6', zone: 'external', active: 1, available: true },
] satisfies Array<Route & { name: string }>
export const display = (route: Route | null) =>
  assignments.find((a) => a.id === route?.id)?.name ?? '等待可用模型'
export const zone = (route: Route) =>
  route.zone === 'internal' ? '内部' : route.zone === 'external' ? '外部' : '未知'
export const reason = {
  allowed: '仓库已列入白名单，允许使用外部模型',
  unknown: '无法核验全部来源，仅允许内部模型',
  sensitive: '仓库未列入白名单，仅允许内部模型',
  stale: '白名单已过期，仅允许内部模型',
}

export function description(scope: Scope, policy: Policy) {
  const decision = evaluate(scope, policy)
  if (decision === 'allowed' && scope.nonGit && !scope.repoIds.length)
    return '已确认是普通目录，不参与仓库白名单判定'
  return reason[decision]
}

export function scopeForProject(id: string | null): Scope {
  return source(['orbit', 'nova', 'atlas', 'pixel', 'scratch'].indexOf(id ?? ''))
}

// Explicit deployment metadata for the sample, keyed by both connection and
// model. Neither a vendor name nor a shared model label classifies another route.
const routes = new Map<string, Map<string, Route>>()
routes.set('enterprise', new Map(assignments.map((r) => [r.name, r])))
function register(agent: string, zone: Route['zone'], models: string[]) {
  routes.set(
    agent,
    new Map(
      models.map((name) => [
        name,
        {
          id: agent + '/' + name,
          zone,
          active: 0,
          available: true,
        },
      ]),
    ),
  )
}
register('codex', 'external', ['GPT-5.4', 'GPT-5.3-Codex', 'GPT-5.4 mini'])
register('claude', 'external', ['Claude Sonnet 4.6', 'Claude Opus 4.6', 'Claude Haiku 4.5'])
register('gemini', 'external', ['Gemini 3.1 Pro', 'Gemini 3 Flash'])
register('opencode', 'external', ['GPT-5.4', 'Claude Sonnet 4.6', 'Gemini 3.1 Pro'])
register('deepseek', 'internal', ['DeepSeek V4 Pro', 'DeepSeek V4 Flash'])
register('zcode', 'internal', ['GLM-5.1', 'GLM-5', 'GLM-4.7', 'GLM-4.5-Air'])
export function routeFor(agentId: string, model: string): Route {
  return routes.get(agentId)?.get(model) ?? { id: '', zone: 'unknown', active: 0, available: false }
}
