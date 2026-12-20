import { pickModel } from '../modes/poolScheduler'

// Preview inputs represent trusted repository identities and resolved model routes.
// A folder, remote alias, agent name or model display name cannot establish either.
export type Scope = { repoIds: readonly string[]; unverified?: boolean; nonGit?: boolean }
export type Policy = { allowedIds: readonly string[]; current: boolean }
export type Route = {
  id: string
  zone: 'internal' | 'external' | 'unknown'
  active: number
  available: boolean
}

function validId(id: string): boolean {
  return typeof id === 'string' && id.length > 0 && id === id.trim()
}

function incomplete(scope: Scope): boolean {
  // Empty data is never proof of a plain directory. The host must confirm it.
  if (scope.unverified || (!scope.repoIds.length && scope.nonGit !== true)) return true
  for (const id of scope.repoIds) {
    if (!validId(id)) return true
  }
  return false
}

// Retain provenance across history, attachments and child results. An unresolved
// source must not disappear when another source contributes a valid identity.
export function combine(...scopes: Scope[]): Scope {
  return {
    repoIds: [...new Set(scopes.flatMap((scope) => scope.repoIds))],
    unverified: scopes.length === 0 || scopes.some(incomplete),
    nonGit: scopes.some((scope) => scope.nonGit === true),
  }
}

export function evaluate(
  scope: Scope,
  policy: Policy,
): 'allowed' | 'sensitive' | 'unknown' | 'stale' {
  if (incomplete(scope)) return 'unknown'
  // Only isolated, positively verified non-Git work is exempt. A Git attachment
  // still has to satisfy the normal allowlist even in a plain directory.
  if (!scope.repoIds.length) return 'allowed'
  if (policy.current !== true) return 'stale'
  return scope.repoIds.every((id) => policy.allowedIds.includes(id)) ? 'allowed' : 'sensitive'
}

// Availability is a scheduling decision. Recheck eligibility with fresh inputs
// for every send, including fixed selections, retries and provider failover.
export function eligible(scope: Scope, policy: Policy, route: Route): boolean {
  if (!validId(route.id)) return false
  return (
    route.zone === 'internal' ||
    (route.zone === 'external' && evaluate(scope, policy) === 'allowed')
  )
}

export function pick(
  scope: Scope,
  policy: Policy,
  routes: readonly Route[],
  cursor = 0,
): Route | null {
  // Leave disabled slots in place so the cursor always refers to the original pool.
  const pool = routes.map((route) => ({
    enabled: eligible(scope, policy, route) && route.available === true,
    active: route.active,
  }))
  const { index } = pickModel(pool, cursor, 0)
  return routes[index] ?? null
}
