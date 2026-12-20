import test from 'node:test'
import assert from 'node:assert/strict'
import { pickModel, type ModelSnapshot } from '../../src/features/modes/poolScheduler'

const now = 15000
const pool = (...entries: ModelSnapshot[]) =>
  entries.map((m, id) => ({
    id,
    maxActive: 1,
    active: 0,
    qps: 2,
    requests: [],
    ...m,
  }))

test('round robin wraps, skips disabled entries and normalizes a stale cursor', () => {
  const models = pool({}, { enabled: false }, {}, {})
  let cursor = 4
  for (const expected of [0, 2, 3, 0]) {
    const { index, nextCursor } = pickModel(models, cursor, now)
    assert.equal(index, expected)
    cursor = nextCursor
  }
  assert.equal(pickModel(models, -1, now).index, 3)
})

test('full queue reports each gate once, with rate gates before concurrency', () => {
  const models = pool(
    { enabled: false },
    { active: 1 },
    { active: 1, requests: [now, now - 999] },
    { active: 1, cooldownUntil: now + 1 },
    { qps: 0 },
    { maxActive: 0 },
  )
  assert.deepEqual(pickModel(models, 2, now), {
    index: -1,
    nextCursor: 2,
    skipped: [
      { index: 2, reason: 'qps' },
      { index: 3, reason: 'cooldown' },
      { index: 4, reason: 'qps' },
      { index: 5, reason: 'busy' },
      { index: 0, reason: 'disabled' },
      { index: 1, reason: 'busy' },
    ],
  })
  assert.deepEqual(pickModel([], 0, now), { index: -1, nextCursor: 0, skipped: [] })
})

test('cooldown expires at its deadline and the rolling window excludes the left boundary', () => {
  const models = pool({
    cooldownUntil: now,
    requests: [now - 1000, now - 2],
    active: 1,
    maxActive: 2,
  })
  assert.equal(pickModel(models, 0, now).index, 0)
})

test('shared QPS forces failover even if a sibling without the aggregate is first', () => {
  const models = pool(
    { group: { id: 'a' } },
    { group: { id: 'a', qps: 1, requests: [now] }, active: 1 },
    { group: { id: 'b' } },
  )
  const snapshot = structuredClone(models)
  assert.deepEqual(pickModel(models, 0, now), {
    index: 2,
    nextCursor: 0,
    skipped: [
      { index: 0, reason: 'group-qps' },
      { index: 1, reason: 'group-qps' },
    ],
  })
  assert.deepEqual(models, snapshot)
  assert.equal(pickModel(models, 0, now + 1000).index, 0)
})

test('group cooldown blocks siblings, with no double-counting after retry', () => {
  const group = { id: 'a', qps: 2, requests: [now], cooldownUntil: now + 5 }
  const models = pool({ group }, { group: { ...group, cooldownUntil: 0 } })
  assert.deepEqual(pickModel(models, 1, now).skipped, [
    { index: 1, reason: 'group-cooldown' },
    { index: 0, reason: 'group-cooldown' },
  ])
  assert.equal(pickModel(models, 1, now + 5).index, 1)
})

test('no aggregate history is inferred from individual request counts', () => {
  const models = pool({ group: { id: 'a', qps: 1 }, requests: [now] })
  assert.equal(pickModel(models, 0, now).index, 0)
})

test('prefer an idle model, then the smallest absolute session count independent of capacity', () => {
  const models = pool(
    { active: 3, maxActive: 50 },
    { active: 1, maxActive: 2 },
    { active: 0, maxActive: 3 },
  )
  assert.deepEqual(pickModel(models, 0, now), {
    index: 2,
    nextCursor: 0,
    skipped: [
      { index: 0, reason: 'load' },
      { index: 1, reason: 'load' },
    ],
  })
  models[2].active = 2
  assert.deepEqual(pickModel(models, 0, now), {
    index: 1,
    nextCursor: 2,
    skipped: [{ index: 0, reason: 'load' }],
  })
  models[0].active = 0
  assert.equal(pickModel(models, 2, now).index, 0)
})

test('tie-breaking rotates across the least occupied eligible models only', () => {
  const models = pool(
    { active: 1, maxActive: 4 },
    { cooldownUntil: now + 1 },
    { active: 2, maxActive: 4 },
    { active: 1, maxActive: 4 },
    { enabled: false },
    { requests: [now, now] },
  )
  let cursor = 2
  for (const expected of [3, 0, 3, 0]) {
    const choice = pickModel(models, cursor, now)
    assert.equal(choice.index, expected)
    cursor = choice.nextCursor
  }
  assert.equal(pickModel(models, cursor, now + 1).index, 1)
})
