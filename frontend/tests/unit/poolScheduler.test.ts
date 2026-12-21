import test from 'node:test'
import assert from 'node:assert/strict'
import { pickModel, type ModelSnapshot } from '../../src/features/modes/poolScheduler'

const pool = (...entries: ModelSnapshot[]) => entries.map((m) => ({ active: 0, ...m }))

test('round robin wraps, skips disabled entries and normalizes a stale cursor', () => {
  const models = pool({}, { enabled: false }, {}, {})
  let cursor = 4
  for (const expected of [0, 2, 3, 0]) {
    const { index, nextCursor } = pickModel(models, cursor)
    assert.equal(index, expected)
    cursor = nextCursor
  }
  assert.equal(pickModel(models, -1).index, 3)
})

test('disabled and empty pools keep the cursor and never select a model', () => {
  assert.deepEqual(pickModel([{ enabled: false }, { enabled: false }], 1), {
    index: -1,
    nextCursor: 1,
    skipped: [
      { index: 1, reason: 'disabled' },
      { index: 0, reason: 'disabled' },
    ],
  })
  assert.deepEqual(pickModel([]), { index: -1, nextCursor: 0, skipped: [] })
})
test('response history and request volume cannot block or redirect an assignment', () => {
  const model = {
    active: 120,
    qps: 1,
    requests: [1, 1],
    cooldownUntil: 30000,
    group: { id: 'provider', qps: 1, requests: [1] },
  }
  assert.equal(pickModel([model]).index, 0)
  const models = [{ ...model, active: 0 }, { active: 1 }]
  assert.equal(pickModel(models).index, 0)
  assert.equal(pickModel([{ ...model, active: 0 }, { active: 0 }], 1).index, 1)
})

test('prefer an idle model, then the smallest absolute session count independent of capacity', () => {
  const models = pool({ active: 3 }, { active: 1 }, { active: 0 })
  assert.deepEqual(pickModel(models, 0), {
    index: 2,
    nextCursor: 0,
    skipped: [
      { index: 0, reason: 'load' },
      { index: 1, reason: 'load' },
    ],
  })
  models[2].active = 2
  assert.deepEqual(pickModel(models, 0), {
    index: 1,
    nextCursor: 2,
    skipped: [{ index: 0, reason: 'load' }],
  })
  models[0].active = 0
  assert.equal(pickModel(models, 2).index, 0)
})

test('tie-breaking rotates across the least occupied eligible models only', () => {
  const models = pool(
    { active: 1 },
    { enabled: false },
    { active: 2 },
    { active: 1 },
    { enabled: false },
    { enabled: false },
  )
  let cursor = 2
  for (const expected of [3, 0, 3, 0]) {
    const choice = pickModel(models, cursor)
    assert.equal(choice.index, expected)
    cursor = choice.nextCursor
  }
  models[1].enabled = true
  assert.equal(pickModel(models, cursor).index, 1)
})
