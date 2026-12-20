import { managed, routeFor, source } from '../guardrails/catalog'
import { combine, eligible, type Scope } from '../guardrails/policy'
import {
  defaultModels,
  defaultProjects,
  defaultSessions,
  historyProject,
  type Model,
  type Project,
  type Session,
} from './store'

// The local project list can be reordered, edited or extended. Only the original
// demo bindings have a known repository identity. A path alone proves nothing.
export function boundProject(project: Project): number {
  const id = historyProject(project.id)
  return defaultProjects[id]?.path === project.path ? id : -1
}

export function threadScope(s: Session, project: Project | undefined, attaching = false): Scope {
  const scopes = [source(project?.id === s.pid ? boundProject(project) : -1)]
  const original = defaultSessions.find((seed) => seed.id === s.id)
  if (original && original.pid !== s.pid) scopes.push(source(historyProject(original.pid)))
  if (s.historyScope) scopes.push(s.historyScope)
  else if (!original && s.messages.length) scopes.push(source(-1))
  if (s.draft) scopes.push(s.draftScope ?? source(-1))
  // Browser attachments supply filenames only, never verified repository IDs.
  if (attaching || s.messages.some((message) => message.files?.length)) scopes.push(source(-1))
  return combine(...scopes)
}

// Workbench bots are personas. Each stock model has its own demo connection.
const connections = new Map([
  ['gpt', 'codex'],
  ['gpt-code', 'codex'],
  ['sonnet', 'claude'],
  ['pro', 'gemini'],
  ['glm', 'zcode'],
  ['deep-main', 'deepseek'],
  ['deep', 'deepseek'],
])

export function threadRoute(model: Model) {
  const seed = defaultModels.find((item) => item.id === model.id)
  const known = seed && model.name === seed.name && model.provider === seed.provider
  return routeFor(known ? (connections.get(model.id) ?? '') : '', model.name)
}

export function canSendThread(scope: Scope, model: Model) {
  const route = threadRoute(model)
  return model.enabled && route.available && eligible(scope, managed, route)
}
