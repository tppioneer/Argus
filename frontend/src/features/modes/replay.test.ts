import test from 'node:test'
import assert from 'node:assert/strict'
import { recentRun } from './replay'
test('18 · 提供给调度器的已占用数与运行中会话相符', () => {
  const { models, decisions } = recentRun()
  assert.deepEqual(
    models.map((m) => m.active),
    [2, 0, 2],
  )
  for (const [i, m] of models.entries())
    assert.equal(m.active, decisions.filter((d) => d.state === 'running' && d.model === i).length)
})
test('19 · 首个请求收到 429 后继续轮询，冷却中的模型不会立刻收到新任务', () => {
  const { decisions } = recentRun()
  const log = decisions.find((d) => d.sessionId === 'B01-05')
  assert.deepEqual(
    log?.attempts.map((a) => a.reason),
    ['429', 'qps', 'ready'],
  )
  assert.deepEqual(
    decisions[0].attempts.map((a) => a.reason),
    ['cooldown', 'ready'],
  )
  assert.equal(new Set(decisions.map((d) => d.sessionId)).size, decisions.length)
})
