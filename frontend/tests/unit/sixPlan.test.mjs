import test from 'node:test'
import assert from 'node:assert/strict'
import {
  advance,
  branch,
  decide,
  delivery,
  directory,
  exportText,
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
    assert.equal(exportText(p), '')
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
  assert.equal(exportText(done).match(/## #105/g).length, 6)
  assert.match(exportText(done), /提示重复提交/)
})
test('四任务和五任务两条路径均可逐项批准并交付', () => {
  for (const split of [false, true]) {
    let p = { ...start, split, manual: true }
    assert.equal(advance(p), p)
    assert.equal(remaining(p).length, jobs(split).length + 2)
    for (const q of questions(p)) p = decide(p, q.key, q.choices[0])
    const done = advance(advance(p))
    assert.equal(done.finished.length, jobs(split).length)
    assert.equal(new Set(delivery(done).map((i) => i.job.id)).size, jobs(split).length)
    assert.match(exportText(done), /测试|验证通过/)
  }
})
