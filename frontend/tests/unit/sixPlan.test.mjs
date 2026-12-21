import test from 'node:test'
import assert from 'node:assert/strict'
import {
  advance,
  branch,
  decide,
  delivery,
  directory,
  message,
  batch,
  hasTree,
  publish,
  gitState,
  schedule,
  initialPlan,
  jobs,
  questions,
  remaining,
  revise,
  splitRequest,
  status,
} from '../../src/features/bot/sixPlan.ts'

const first = { ...initialPlan(), stage: 'plan' }
const second = revise(first, splitRequest)
const start = { ...second, stage: 'run' }
const states = (p) => jobs(p.split).map((j) => status(p, j))
test('六单拆解 · 原单不丢失，反复调整不自动派发', () => {
  assert.equal(jobs(first.split).length, 4)
  assert.equal(jobs(second.split).length, 5)
  assert.equal(second.revision, 2)
  assert.equal(revise(second, '将两个订单问题合并').split, false)
  for (const p of [first, second]) {
    assert.deepEqual(
      jobs(p.split)
        .flatMap((j) => j.tickets)
        .sort(),
      [1050, 1051, 1052, 1053, 1054, 1055],
    )
    assert.equal(new Set(states(p)).has('未派发'), true)
    assert.equal(advance(p), p)
    assert.deepEqual(p.git, {})
  }
  for (const text of ['把 #1050 和 #1051 拆开', '不要拆开订单', '未知调整'])
    assert.equal(revise(first, text), first)
  assert.equal(revise(start, '合并订单'), start)
})
test('自主执行 · 两个独立决定，前置验证和三个并行修复互不阻塞', () => {
  assert.deepEqual(states(start), ['执行中', '执行中', '执行中', '待决策', '待决策'])
  const firstPass = advance(start)
  assert.deepEqual(firstPass.finished, [1, 2, 3])
  const repeat = decide(firstPass, 'repeat', '提示重复提交')
  assert.equal(states(repeat)[4], '等待 04')
  assert.equal(advance(repeat), repeat)
  assert.equal(decide(repeat, 'repeat', '返回已有订单'), repeat)
  assert.equal(decide(repeat, 'refund', '不匹配'), repeat)
  const refund = decide(repeat, 'refund', '进入人工退款审核')
  assert.deepEqual(states(refund).slice(3), ['执行中', '等待 04'])
  const done = advance(advance(refund))
  assert.equal(done.finished.length, 5)
  assert.equal(remaining(done).length, 0)
  assert.equal(advance(done), done)
  assert.equal(delivery(done)[0].job.id, delivery(done)[5].job.id)
  assert.equal(new Set(jobs(true).map(branch)).size, 5)
  assert.equal(new Set(jobs(true).map(directory)).size, 5)
  assert.equal(delivery(done).length, 6)
  assert.equal(delivery(done)[4].decision, '提示重复提交')
})
test('四任务和五任务两条路径均可逐项批准并交付', () => {
  for (const split of [false, true]) {
    let p = { ...start, split, manual: true }
    assert.equal(advance(p), p)
    assert.equal(remaining(p).length, jobs(split).length + 2)
    for (const q of questions(p)) p = decide(p, q.key, q.choices[0])
    const done = advance(advance(advance(p)))
    assert.equal(done.finished.length, jobs(split).length)
    assert.equal(new Set(delivery(done).map((i) => i.job.id)).size, jobs(split).length)
    assert.deepEqual(done.git, {})
  }
})

test('按就绪顺序自动补位，暂停保留工作区，其他项目不能进入本批', () => {
  const p = schedule(start)
  const appended = message(p, '再帮我处理 #1056 和 #1057')
  assert.deepEqual(batch(appended)[1].tickets, [1051, 1056])
  assert.equal(batch(appended).length, 6)
  assert.equal(delivery(appended).length, 8)
  assert.equal(batch(message(appended, '追加 #1056 和 #1057')).length, 6)
  assert.equal(batch(message(p, '追加 Nova API #1057')).length, 5)
  const both = decide(appended, 'refund', '原路自动退款')
  assert.deepEqual(both.queued, [6, 4])
  assert.deepEqual(both.active, [1, 2, 3])
  assert.equal(hasTree(both, batch(both)[5]), false)
  const paused = message(both, '暂停 #1052')
  assert.deepEqual(paused.active, [1, 2, 6])
  assert.equal(hasTree(paused, batch(paused)[2]), true)
  const resumed = message(paused, '恢复 #1052')
  assert.equal(status(resumed, batch(resumed)[2]), '排队中')
  assert.deepEqual(resumed.queued, [4, 3])
  const refill = advance(resumed)
  assert.deepEqual(refill.active, [2, 6, 4])
  assert.deepEqual(advance(refill).active, [6, 4, 3])
  assert.deepEqual(advance(both).active, [2, 3, 6])
})
test('仅分析不写入，默认不提交；按分支单独确认，已完成步骤不可回退', () => {
  const readOnly = schedule({ ...start, scope: 0 })
  assert.deepEqual(readOnly.started, [])
  const p = advance(schedule(start))
  assert.deepEqual(p.git, {})
  assert.deepEqual(message(p, '提交代码').git, {})
  assert.equal(publish(p, [2, 4], 4), p)
  const one = publish(p, [2], 2)
  assert.equal(gitState(one, batch(p)[0]), 1)
  assert.equal(gitState(one, batch(p)[1]), 2)
  const combined = publish(one, [1, 2, 3], 4)
  assert.deepEqual(combined.git, { 1: 4, 2: 4, 3: 4 })
  assert.deepEqual(publish(combined, [2], 3).git, combined.git)
  for (const scope of [2, 3, 4])
    assert.deepEqual(advance(schedule({ ...start, scope })).git, { 1: scope, 2: scope, 3: scope })
})
