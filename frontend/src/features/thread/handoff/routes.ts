import type { Scope } from '../../guardrails/policy'
import type { Profile } from '../../modes/types'
import { canSendThread, threadRoute } from '../guardedThread'
import { defaultModels, type Model } from '../store'

export type Candidate = { id: string; model: Model; reason?: string }

// A connection's model picker and the workbench catalog can change independently.
// Recompute on selection. Disabling a plan must block every model on that plan.
export function candidates(
  profile: Profile,
  models: Model[],
  exhausted: readonly string[],
  scope?: Scope,
): Candidate[] {
  const rows: Candidate[] = []
  for (const id of new Set(profile.connected)) {
    if (!['codex', 'claude', 'zcode', 'deepseek'].includes(id)) continue
    const prefs = profile.prefs[id]
    const matches = (model: Model) => threadRoute(model).id.startsWith(id + '/')
    const registered = defaultModels.filter(matches)
    if (!registered.length) continue
    const configured = models.filter((m) => matches(m) && prefs?.models.includes(m.name))
    const enabled = configured.filter((m) => m.enabled && threadRoute(m).available)
    const allowed = scope ? enabled.filter((m) => canSendThread(scope, m)) : enabled
    const pool = [allowed, enabled, configured, registered].find((group) => group.length)!
    const model = pool.find((m) => m.name === prefs?.main) ?? pool[0]
    let reason: string | undefined
    if (exhausted.includes(id)) reason = '额度已用完'
    else if (id === 'claude' && !profile.logged) reason = '需登录'
    else if (!enabled.length) reason = '模型不可用'
    else if (!allowed.length) reason = '仓库限制'
    rows.push(reason ? { id, model, reason } : { id, model })
  }
  return rows
}
