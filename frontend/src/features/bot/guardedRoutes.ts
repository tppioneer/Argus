import { assignments, routeFor, scopeForProject, managed } from '../guardrails/catalog'
import { combine, eligible, pick, type Policy, type Scope } from '../guardrails/policy'
import type { Session } from './dispatch'

// Connections available to the Bot sample. A service must resolve the actual
// endpoint again before every call. A display name alone never grants access.
export const enterprise = '企业 Agent'
const connections = new Map([
  [enterprise, { id: 'enterprise', models: assignments.map((m) => m.name) }],
  ['Codex', { id: 'codex', models: ['GPT-5.4'] }],
  ['Claude Code', { id: 'claude', models: ['Claude Sonnet 4.6'] }],
  ['OpenCode', { id: 'opencode', models: ['GPT-5.4', 'Claude Sonnet 4.6', 'Gemini 3.1 Pro'] }],
  ['ZCode', { id: 'zcode', models: ['GLM-5'] }],
  ['DeepSeek Harness', { id: 'deepseek', models: ['DeepSeek V4 Pro'] }],
])

export function workerConnection(worker: string) {
  return connections.get(worker)
}

export function assignedRoute({ worker, model }: Pick<Session, 'worker' | 'model'>) {
  return routeFor(connections.get(worker)?.id ?? '', model)
}

// A host may see the complete conversation, including future batches and
// unverified uploads. Reserve an internal route from the start.
export function hostModel(worker: string) {
  return connections.get(worker)?.models.find((model) => {
    const route = assignedRoute({ worker, model })
    return route.available && route.zone === 'internal'
  })
}

export function taskScope(row: Pick<Session, 'projectId' | 'scope' | 'kind'>) {
  const inputs = [scopeForProject(row.projectId)]
  if (row.scope) inputs.push(row.scope)
  if (row.kind === 'external') inputs.push(scopeForProject(null))
  return combine(...inputs)
}

export function mayContinue(
  row: Pick<Session, 'worker' | 'model' | 'scope' | 'projectId' | 'kind'>,
  policy: Policy = managed,
) {
  const route = assignedRoute(row)
  return route.available && eligible(taskScope(row), policy, route)
}

export function chooseModel(
  worker: string,
  scope: Scope,
  policy: Policy,
  sessions: readonly Session[],
  internalOnly = false,
) {
  const names = connections.get(worker)?.models ?? []
  const routes = names.map((model) => {
    const route = assignedRoute({ worker, model })
    const additional = sessions.filter(
      (s) => (s.phase === 'analysis' || s.phase === 'fix') && assignedRoute(s).id === route.id,
    ).length
    return {
      ...route,
      active: route.active + additional,
      available: route.available && (!internalOnly || route.zone === 'internal'),
    }
  })
  const previous = [...sessions]
    .reverse()
    .find((s) => s.worker === worker && names.includes(s.model))
  const cursor = previous ? names.indexOf(previous.model) + 1 : 0
  const chosen = pick(scope, policy, routes, cursor)
  return chosen ? names[routes.indexOf(chosen)] : ''
}
