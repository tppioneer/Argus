import test from 'node:test'
import assert from 'node:assert/strict'
import {
  assignProject,
  canResolve,
  decisionsFor,
  reminderVisible,
  shouldDispatch,
  type Phase,
  type Task,
} from './queue'

const ticket = (n: number, phase: Phase): Task => ({
  n,
  title: '任务 ' + n,
  phase,
  project: '未指定项目',
  icon: '',
})

test('one routing decision can start several read-only threads, unrelated approvals stay pending', () => {
  const tasks = [
    ticket(1201, 'route'),
    ticket(1202, 'route'),
    ticket(1203, 'route'),
    ticket(1042, 'plan'),
  ]
  assert.deepEqual(decisionsFor(tasks), ['route', 'plan'])
  const partial = assignProject(tasks, [1201, 1203, 1042], 'Nova API')
  assert.deepEqual(
    partial.map((t) => t.phase),
    ['running', 'route', 'running', 'plan'],
  )
  assert.equal(partial[0].project, 'Nova API')
  assert.equal(tasks[0].phase, 'route')
  assert.deepEqual(decisionsFor(partial), ['route', 'plan'])
  const rest = assignProject(partial, [1202], 'Orbit Web')
  assert.deepEqual(decisionsFor(rest), ['plan'])
  assert.equal(rest[0].project, 'Nova API')
  assert.equal(rest[1].project, 'Orbit Web')
})

test('dispatch slows at two pending decisions, releases on idle workers or cleared backlog', () => {
  assert.equal(shouldDispatch(true, true, 2, 1), false)
  assert.equal(shouldDispatch(true, true, 2, 0), true)
  assert.equal(shouldDispatch(true, true, 1, 1), true)
  assert.equal(shouldDispatch(true, false, 2, 1), true)
  assert.equal(shouldDispatch(false, false, 2, 0), false)
})

test('focus defers reminders until a break or full stall, respects dismissal', () => {
  assert.equal(reminderVisible(2, false, false, false, true), false)
  assert.equal(reminderVisible(2, false, false, true, true), true)
  assert.equal(reminderVisible(2, false, true, false, true), true)
  assert.equal(reminderVisible(2, true, true, false, true), false)
  assert.equal(reminderVisible(2, false, false, false, false), true)
  assert.equal(reminderVisible(0, false, true, true, false), false)
})

test('the write decision is invalid after a newer plan arrives, until explicitly reviewed', () => {
  assert.equal(canResolve('approved', false, 2, 2), true)
  assert.equal(canResolve('approved', true, 3, 3), false)
  assert.equal(canResolve('approved', false, 3, 2), false)
  assert.equal(canResolve('approved', false, 3), false)
  assert.equal(canResolve('approved', false, 3, 3), true)
  assert.equal(canResolve('declined', true, 3), true)
  assert.equal(canResolve('adjust', true, 3), true)
})
