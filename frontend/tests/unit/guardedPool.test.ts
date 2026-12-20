import assert from 'node:assert/strict'
import test from 'node:test'
import {
  AUTO,
  canAssign,
  resolveAssignment,
  sessionPool,
  type SessionGuard,
} from '../../src/features/modes/sessionPool'
import type { Route } from '../../src/features/guardrails/policy'

const agent = { id: 'enterprise' }
const names = ['shared', 'local', 'unknown']
const routes: Record<string, Route> = {
  shared: { id: 'ext-a', zone: 'external', available: true, active: 0 },
  local: { id: 'int-b', zone: 'internal', available: true, active: 3 },
  unknown: { id: 'other', zone: 'unknown', available: true, active: 0 },
}
const sensitive: SessionGuard = {
  scope: { repoIds: ['nova'] },
  policy: { current: true, allowedIds: ['orbit'] },
  routeFor: (_agent, name) => routes[name],
}
const allowed = { ...sensitive, scope: { repoIds: ['orbit'] } }

test('guarded fixed and automatic picks reject unverified and restricted routes together', () => {
  const pool = sessionPool(agent.id, names, [], sensitive)
  assert.equal(pool.models.length, 3)
  assert.equal(pool.next?.name, 'local')
  assert.equal(resolveAssignment(agent, AUTO, pool)?.model, 'local')
  assert.equal(resolveAssignment(agent, 'shared', pool), null)
  assert.equal(resolveAssignment(agent, 'unknown', pool), null)
  const trusted = sessionPool(agent.id, names, [], allowed)
  assert.equal(resolveAssignment(agent, AUTO, trusted)?.model, 'shared')
  assert.equal(resolveAssignment(agent, 'unknown', trusted), null)
  assert.equal(
    resolveAssignment(agent, 'shared', sessionPool(agent.id, names, []))?.model,
    'shared',
  )
})

test('exact route and current scope are checked again after preview', () => {
  const assignment = resolveAssignment(agent, 'shared', sessionPool(agent.id, names, [], allowed))
  assert.ok(assignment)
  assert.ok(canAssign(assignment, allowed))
  assert.equal(canAssign(assignment, sensitive), false)
  assert.equal(
    canAssign(assignment, { ...allowed, routeFor: () => ({ ...routes.shared, id: 'ext-b' }) }),
    false,
  )
  assert.equal(
    canAssign(assignment, { ...allowed, routeFor: () => ({ ...routes.shared, available: false }) }),
    false,
  )
  assert.equal(
    canAssign(assignment, { ...allowed, policy: { ...allowed.policy, current: false } }),
    false,
  )
})

test('a saturated internal model cannot spill into the idle external route', () => {
  const context: SessionGuard = {
    ...sensitive,
    routeFor: (_agent, name) => ({ ...routes[name], available: name !== 'local' }),
  }
  const pool = sessionPool(agent.id, names, [], context)
  assert.equal(pool.next, undefined)
  assert.equal(resolveAssignment(agent, AUTO, pool), null)
  assert.equal(resolveAssignment(agent, 'local', pool), null)
})

test('guarded pools retain session load and rotate past unavailable models on a tie', () => {
  const context: SessionGuard = {
    ...allowed,
    routeFor: (_agent, name) => ({ ...routes[name], active: 0 }),
  }
  const a = resolveAssignment(agent, AUTO, sessionPool(agent.id, names, [], context))
  assert.ok(a)
  const running = { assignments: [a] }
  const pool = sessionPool(agent.id, names, [running], context)
  assert.equal(pool.models[0].active, 1)
  assert.equal(pool.next?.name, 'local')
  const ended = sessionPool(agent.id, names, [{ ...running, ended: true }], context)
  assert.equal(ended.models[0].active, 0)
  assert.equal(ended.next?.name, 'local')
})
