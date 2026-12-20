import { strict as assert } from 'node:assert'
import test from 'node:test'
import { managed } from '../../src/features/guardrails/catalog'
import { assignedRoute, enterprise, mayContinue } from '../../src/features/bot/guardedRoutes'
import {
  act,
  byId,
  byPath,
  independent,
  readInput,
  reportExample,
  route,
  rowsOf,
  seed,
  titleExample,
  transition,
} from '../../src/features/bot/relayLogic'
import type { DispatchInput } from '../../src/features/bot/dispatch'

const request: DispatchInput = {
  botId: 'dispatcher',
  choice: { worker: enterprise, projectId: null },
  titles: readInput(titleExample).titles,
}
const choice = { worker: 'Codex', projectId: 'orbit' }
const approval = { type: 'approve', revision: 0 } as const

test('Bot default fixture stays unrestricted and keeps existing sessions unchanged', () => {
  const result = route(seed(), {
    ...request,
    choice: { worker: 'OpenCode', projectId: null },
    paths: reportExample,
  })
  assert.equal(result.state.policy, undefined)
  assert.equal(result.batch?.host, undefined)
  assert.ok(result.state.sessions.every((s) => !s.scope && s.phase !== 'blocked'))
  const nova = byId('S-1046', result.state.sessions)!
  assert.equal(transition(nova, approval).phase, 'fix')
})

test('Bot keeps a mixed batch internal at the host and isolates the child routes, including appends', () => {
  const result = route(seed(managed), request)
  const { batch, state } = result
  assert.equal(assignedRoute(batch!.host!).zone, 'internal')
  const [web, api] = rowsOf(batch, state.sessions)
  assert.equal(assignedRoute(web).zone, 'external')
  assert.equal(assignedRoute(api).zone, 'internal')
  const added = route(state, {
    ...request,
    titles: ['小屏幕下表头遮挡第一行'],
    appendTo: batch!.id,
  })
  assert.equal(added.batch?.host, batch!.host)
  assert.equal(added.state.policy, managed)
  assert.equal(byId(api.sessionId, added.state.sessions), api)
  assert.equal(byId(web.sessionId, added.state.sessions), web)
  const declined = route(seed(managed), { ...request, host: { worker: 'Codex', model: 'GPT-5.4' } })
  assert.equal(declined.batch, undefined)
  assert.match(declined.skipped[0], /主控需要内部模型/)
})

test('A restricted historical route cannot be revised or approved. An explicit fresh internal analysis needs fresh approval', () => {
  const result = route(seed(managed), { ...request, paths: reportExample, titles: [] })
  const [web, api] = rowsOf(result.batch, result.state.sessions)
  assert.equal(web.phase, 'review')
  assert.equal(api.phase, 'blocked')
  assert.equal(api.worker, 'OpenCode')
  assert.equal(api.model, 'GPT-5.4')
  assert.equal(transition(api, approval), api)
  assert.equal(transition(api, { type: 'revise', content: '重新执行' }), api)
  const next = act(result.state, [web.sessionId], approval)
  assert.equal(byId(web.sessionId, next.sessions)?.phase, 'fix')
  const restarted = act(next, [api.sessionId], { type: 'internal' })
  const [working, replacement] = rowsOf(restarted.batches[0], restarted.sessions)
  assert.equal(working.phase, 'fix')
  assert.notEqual(replacement.sessionId, api.sessionId)
  assert.equal(byPath(api.path!, restarted.sessions)?.sessionId, api.sessionId)
  assert.equal(assignedRoute(replacement).zone, 'internal')
  assert.equal(replacement.phase, 'analysis')
  assert.equal(transition(replacement, approval), replacement)
  const ready = transition(replacement, { type: 'returned' })
  assert.equal(transition(ready, approval).phase, 'fix')
  assert.equal(act(restarted, [api.sessionId], { type: 'internal' }), restarted)
})

test('An uploaded report cannot inherit external access from its destination project or a matching filename', () => {
  const initial = seed(managed)
  const uploaded = { name: '80632517.md', body: initial.sessions[0].body }
  const result = route(initial, { ...request, titles: [], uploads: [uploaded] })
  const [item] = rowsOf(result.batch, result.state.sessions)
  assert.equal(item.kind, 'external')
  assert.equal(item.phase, 'project')
  const assigned = transition(item, { type: 'assign', projectId: 'orbit' })
  assert.equal(assigned.scope?.unverified, true)
  assert.equal(assignedRoute(assigned).zone, 'internal')
  assert.equal(mayContinue({ ...assigned, worker: 'Codex', model: 'GPT-5.4' }), false)
  const forced = route(initial, { ...request, choice, titles: [], uploads: [uploaded] })
  assert.equal(rowsOf(forced.batch, forced.state.sessions)[0].phase, 'blocked')
})

test('A stale allowlist and an unverified project inference cannot permit external retry or assignment', () => {
  const result = route(seed(managed), request)
  const [web, api] = rowsOf(result.batch, result.state.sessions)
  const revoked = { ...result.state, policy: { ...managed, current: false } }
  const stale = act(revoked, [web.sessionId, api.sessionId], { type: 'returned' })
  assert.equal(byId(web.sessionId, stale.sessions), web)
  assert.equal(byId(api.sessionId, stale.sessions)?.phase, 'review')
  const review = transition(web, { type: 'returned' })
  assert.equal(transition(review, approval, revoked.policy), review)
  assert.equal(transition(review, { type: 'revise', content: '修改' }, revoked.policy), review)
  const inferred = independent(seed(managed), '前端失败', {
    worker: 'Codex',
    projectId: null,
  }).sessions.at(-1)!
  assert.equal(inferred.phase, 'blocked')
  assert.ok(inferred.scope?.unverified)
  const conflicting = independent(seed(managed), request.titles![1], choice).sessions.at(-1)!
  assert.equal(conflicting.phase, 'blocked')
})
test('Switching a draft from a sensitive project to an allowed one leaves both title entry points restricted', () => {
  const draftScope = seed(managed).sessions[1].scope
  const input = {
    ...request,
    choice: { worker: enterprise, projectId: 'orbit' },
    titles: ['登录超时异常'],
    draftScope,
  }
  const group = route(seed(managed), input)
  const [sent] = rowsOf(group.batch, group.state.sessions)
  assert.equal(assignedRoute(sent).zone, 'internal')
  const child = independent(seed(managed), input.titles[0], input.choice, draftScope).sessions.at(
    -1,
  )!
  assert.equal(assignedRoute(child).zone, 'internal')
  const cleared = independent(seed(managed), input.titles[0], input.choice).sessions.at(-1)!
  assert.equal(assignedRoute(cleared).zone, 'external')
})
