import assert from 'node:assert/strict'
import test from 'node:test'
import {
  combine,
  eligible,
  evaluate,
  pick,
  type Policy,
  type Route,
  type Scope,
} from '../../src/features/guardrails/policy'

const web: Scope = { repoIds: ['forge-a:471'] }
const docs: Scope = { repoIds: ['forge-a:613'] }
const api: Scope = { repoIds: ['forge-a:209'] }
const policy: Policy = { current: true, allowedIds: ['forge-a:471', 'forge-a:613'] }
const local: Route = { id: 'core', zone: 'internal', active: 2, available: true }
const remote: Route = { id: 'edge', zone: 'external', active: 0, available: true }

test('only exact repository identities grant external access', () => {
  assert.equal(evaluate(web, policy), 'allowed')
  assert.equal(eligible(web, policy, remote), true)
  assert.equal(eligible(web, policy, local), true)
  for (const id of ['forge-b:471', 'forge-a:4711', 'forge-a:47', 'FORGE-A:471']) {
    const other = { repoIds: [id] }
    assert.equal(evaluate(other, policy), 'sensitive')
    assert.equal(eligible(other, policy, remote), false)
  }
  assert.equal(evaluate(web, { current: true, allowedIds: [] }), 'sensitive')
})

test('unknown origins stay internal, including unresolved files added to a trusted scope', () => {
  const absent = { repoIds: [] }
  for (const scope of [
    absent,
    { repoIds: new Array<string>(1) },
    combine(),
    combine(web, absent),
    combine(combine(absent, docs), web),
    { repoIds: ['forge-a:471', ''] },
    { repoIds: [' forge-a:471'] },
    { ...web, unverified: true },
  ]) {
    assert.equal(evaluate(scope, policy), 'unknown')
    assert.equal(eligible(scope, policy, remote), false)
    assert.equal(pick(scope, policy, [remote, local]), local)
  }
})

test('unknown routes are blocked even under a trusted agent and an allowlisted repository', () => {
  const unknown: Route = { ...remote, zone: 'unknown' }
  assert.equal(eligible(web, policy, unknown), false)
  assert.equal(eligible(web, policy, { ...local, id: '' }), false)
  assert.equal(pick(web, policy, [unknown]), null)
})

test('children retain isolated scopes while mixed Bot results require an internal model', () => {
  const merged = combine(web, docs, web)
  assert.deepEqual(merged.repoIds, ['forge-a:471', 'forge-a:613'])
  assert.equal(evaluate(merged, policy), 'allowed')
  const summary = combine(merged, api)
  assert.equal(evaluate(summary, policy), 'sensitive')
  assert.equal(pick(summary, policy, [local, remote]), local)
  assert.equal(pick(web, policy, [local, remote]), remote)
  assert.equal(eligible(combine(summary, web), policy, remote), false)
})

test('a previous selection cannot authorize a retry after expiry, revocation or rerouting', () => {
  const selected = pick(web, policy, [local, remote])
  assert.ok(selected)
  assert.equal(selected, remote)
  const stale = { ...policy, current: false }
  const revoked = { current: true, allowedIds: docs.repoIds }
  assert.equal(evaluate(web, stale), 'stale')
  assert.equal(evaluate(web, revoked), 'sensitive')
  for (const latest of [stale, revoked]) {
    assert.equal(eligible(web, latest, selected), false)
    assert.equal(pick(web, latest, [selected, local]), local)
    assert.equal(eligible(web, latest, { ...local, zone: 'external' }), false)
  }
})

test('saturated internal routes queue sensitive work without external fallback', () => {
  const busy = { ...local, available: false }
  assert.equal(eligible(api, policy, busy), true)
  assert.equal(pick(api, policy, [busy, remote]), null)
  assert.equal(pick(api, policy, [remote]), null)
  assert.equal(pick(web, policy, [busy, remote]), remote)
  assert.equal(pick(web, policy, []), null)
})

test('scheduling honors least load and rotates ties using indices from the whole pool', () => {
  const sibling = { ...local, id: 'second' }
  const routes = [local, remote, sibling]
  assert.equal(pick(api, policy, routes, 0), local)
  assert.equal(pick(api, policy, routes, 1), sibling)
  assert.equal(pick(api, policy, routes, 3), local)
  assert.equal(pick(web, policy, routes, 2), remote)
  assert.equal(pick(web, policy, [local, { ...remote, active: 5 }], 1), local)
})

import { resolveGuardrails } from '../../src/features/guardrails/config'
import {
  managed,
  routeFor,
  scopeForProject,
  source,
  sources,
} from '../../src/features/guardrails/catalog'

test('deployment opts in explicitly, managed builds take precedence', () => {
  for (const c of [
    undefined,
    null,
    {},
    { guardrails: {} },
    { guardrails: { enabled: false } },
    { guardrails: { enabled: 'true' } },
    { guardrails: { enabled: 1 } },
  ]) {
    assert.equal(resolveGuardrails(c), false)
    assert.equal(resolveGuardrails(c, true), true)
  }
  assert.equal(resolveGuardrails({ guardrails: { enabled: true } }), true)
})

test('a verified plain folder is different from an unknown Git origin or an omitted project', () => {
  const plain = scopeForProject('scratch')
  assert.equal(evaluate(plain, managed), 'allowed')
  assert.equal(evaluate(combine(plain, plain), managed), 'allowed')
  assert.equal(eligible(plain, { ...managed, current: false }, remote), true)
  for (const unknown of [
    source(-1),
    source(3),
    source(902),
    scopeForProject(null),
    scopeForProject('not-a-project'),
  ]) {
    assert.equal(evaluate(unknown, managed), 'unknown')
    assert.equal(eligible(combine(plain, unknown), managed, remote), false)
  }
  assert.equal(eligible(sources([4, 0]), managed, remote), true)
  assert.equal(eligible(sources([4, 1, 0]), managed, remote), false)
  assert.equal(eligible(sources([4, 0]), { ...managed, current: false }, remote), false)
  assert.equal(eligible(combine(plain, scopeForProject('nova')), managed, local), true)
})

test('only verified agent and route pairs grant model access', () => {
  const api = scopeForProject('nova')
  assert.equal(eligible(api, managed, routeFor('enterprise', 'Qwen3-Coder')), true)
  assert.equal(eligible(api, managed, routeFor('enterprise', 'GPT-5.4')), false)
  assert.equal(eligible(scopeForProject('orbit'), managed, routeFor('enterprise', 'GPT-5.4')), true)
  for (const name of ['Qwen3-Coder', 'GPT-5.4']) {
    assert.equal(eligible(scopeForProject('orbit'), managed, routeFor('unknown', name)), false)
  }
})
