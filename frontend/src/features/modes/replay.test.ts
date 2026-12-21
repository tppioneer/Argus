import test from 'node:test'
import assert from 'node:assert/strict'
import { recentRun } from './replay'
test('18 · 提供给调度器的已占用数与运行中会话相符', () => {
  const { models, decisions } = recentRun()
  assert.deepEqual(
    models.map((m) => m.active),
    [1, 1, 1],
  )
  for (const [i, m] of models.entries())
    assert.equal(m.active, decisions.filter((d) => d.state === 'running' && d.model === i).length)
})
test('19 · 429 只记录一次响应，不转派，下一项仍可选择该模型', () => {
  const { decisions, models } = recentRun()
  const log = decisions.find((d) => d.id === 'ORB-245')
  const next = decisions.find((d) => d.id === 'ORB-246')
  assert.ok(log && next)
  assert.equal(log.response, 'HTTP 429 Too Many Requests')
  assert.equal(log.state, 'failed')
  assert.equal(models[log.model].name, 'Claude Sonnet 4.6')
  assert.deepEqual(
    log.attempts.map((a) => a.reason),
    ['ready'],
  )
  assert.equal(log.model, log.attempts[0].index)
  assert.equal(next.model, log.model)
  assert.equal(next.state, 'running')
  assert.equal(new Set(decisions.map((d) => d.id)).size, decisions.length)
  assert.equal(new Set(decisions.map((d) => d.sessionId)).size, decisions.length)
})
