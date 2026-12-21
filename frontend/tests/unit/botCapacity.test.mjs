import assert from 'node:assert/strict'
import test from 'node:test'
import { balance, activeTasks, changeLimit } from '../../src/features/bot/botCapacity.ts'
import { seed, route, act, independent, rowsOf } from '../../src/features/bot/relayLogic.ts'
import { initialPlan, schedule, message, advance } from '../../src/features/bot/sixPlan.ts'
import { readPool, writePool, defaultPool } from '../../src/features/modes/poolPreferences.ts'

const profiles = [
  { id: 'default', prefs: { limit: 2 } },
  { id: 'other', prefs: { limit: 1 } },
]
const create = () => balance(seed(), initialPlan(), profiles)
function send(work, botId, title, worker = 'OpenCode') {
  const next = route(work.data, {
    botId,
    choice: { worker, projectId: 'orbit' },
    boundProjectId: 'orbit',
    titles: [title],
  })
  const row = rowsOf(next.batch, next.state.sessions)[0]
  return [balance(next.state, work.six, profiles), row]
}
test('不同对话与子 Agent 共用所属 Bot 的名额，独立会话和另一 Bot 独立计数', () => {
  const [one, a] = send(create(), 'default', 'Orbit Web 搜索')
  const [two, b] = send(one, 'default', 'Orbit Web 搜索2', 'Codex')
  const [three, c] = send(two, 'default', 'Orbit Web 搜索3')
  assert.equal(a.phase, 'analysis')
  assert.equal(b.phase, 'analysis')
  assert.equal(c.phase, 'queued')
  assert.equal(c.waitingForBot, true)
  assert.equal(activeTasks(three, 'default'), 2)
  assert.equal(changeLimit(profiles, three, 'default', 5), profiles)
  assert.equal(changeLimit(profiles, three, 'other', 4)[1].prefs.limit, 4)
  const [both, d] = send(three, 'other', 'Orbit Web 上传')
  assert.equal(d.phase, 'analysis')
  assert.equal(activeTasks(both, 'other'), 1)
  const separate = independent(both.data, 'Orbit Web 测试', {
    worker: 'OpenCode',
    projectId: 'orbit',
  })
  assert.equal(separate.sessions.at(-1).phase, 'analysis')
  const next = act(separate, [a.sessionId], { type: 'returned' })
  assert.equal(next.sessions.find((s) => s.sessionId === c.sessionId).phase, 'analysis')
  assert.equal(activeTasks({ ...both, data: next }, 'default'), 2)
})
test('八单与普通对话互相释放空间，审批等待不锁定，修改后的限制立即用于后续任务', () => {
  const [one, a] = send(create(), 'default', 'Orbit Web 搜索')
  const p = schedule({ ...one.six, stage: 'run' })
  const both = balance(one.data, p, profiles)
  assert.equal(both.six.limit, 2)
  assert.equal(both.six.otherRunning, 1)
  assert.equal(both.six.active.length, 1)
  assert.equal(activeTasks(both, 'default'), 2)
  const full = balance(act(both.data, [a.sessionId], { type: 'returned' }), both.six, profiles)
  assert.equal(full.six.active.length, 2)
  assert.equal(changeLimit(profiles, full, 'default', 3), profiles)
  const [waiting, b] = send(full, 'default', 'Orbit Web 测试')
  assert.equal(b.phase, 'queued')
  const some = balance(waiting.data, message(waiting.six, '暂停 #1050'), profiles)
  assert.equal(some.six.active.length, 2)
  const running = balance(some.data, advance(some.six), profiles)
  assert.equal(running.data.sessions.at(-1).phase, 'analysis')
  const idle = balance(
    act(running.data, [b.sessionId], { type: 'returned' }),
    running.six,
    profiles,
  )
  assert.equal(activeTasks(idle, 'default'), 0)
  for (const n of [0, 9, 2.5]) assert.equal(changeLimit(profiles, idle, 'default', n), profiles)
  const updated = changeLimit(profiles, idle, 'default', 1)
  assert.equal(balance(idle.data, idle.six, updated).six.limit, 1)
})
test('旧轮询设置仅保留模型选择，不继承或继续保存并发数', () => {
  const original = globalThis.localStorage
  let payload = JSON.stringify({ limit: 1, config: [defaultPool().config[1]] })
  globalThis.localStorage = {
    getItem: () => payload,
    setItem: (_, value) => {
      payload = value
    },
  }
  try {
    const pool = readPool()
    assert.equal(pool.config[0].id, defaultPool().config[1].id)
    assert.equal('limit' in pool, false)
    writePool(pool)
    assert.equal('limit' in JSON.parse(payload), false)
  } finally {
    if (original === undefined) delete globalThis.localStorage
    else globalThis.localStorage = original
  }
})
