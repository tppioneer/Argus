import test from 'node:test'
import assert from 'node:assert/strict'
import {
  sessionPool,
  AUTO,
  resolveAssignment,
  type PoolAgent,
  type PoolSession,
} from '../../src/features/modes/sessionPool'

const a = { id: 'a', name: 'Example' }
const names = ['m1', 'm2', 'm3']
function decide(sessions: PoolSession[], choice: string = AUTO, agent: PoolAgent = a) {
  const result = resolveAssignment(agent, choice, sessionPool(agent.id, names, sessions))
  assert.ok(result)
  return result
}

test('a preview takes no seats, starts increment once, finishing releases the original model', () => {
  const sessions: PoolSession[] = []
  assert.deepEqual(decide(sessions), decide(sessions))
  for (const name of [...names, ...names]) {
    const next = decide(sessions)
    assert.equal(next.model, name)
    sessions.unshift({ assignments: [next] })
  }
  sessions[1].ended = true
  assert.equal(decide(sessions).model, 'm2')
  assert.equal(decide(sessions).active, 1)
  assert.equal(sessions[0].assignments[0].model, 'm3')
})

test('pinned and multi-agent sessions affect occupancy, model preferences are respected', () => {
  const b = { id: 'b' }
  const sessions = [{ assignments: [decide([], 'm1'), decide([], 'm2', b)] }]
  assert.equal(decide(sessions, 'm1').active, 1)
  assert.equal(decide(sessions).model, 'm2')
  assert.equal(decide(sessions, AUTO, b).model, 'm1')
  assert.equal(sessionPool('a', ['m1', 'm3'], sessions).next?.name, 'm3')
  assert.equal(sessionPool('a', ['m1'], sessions).next?.active, 1)
  assert.equal(resolveAssignment(a, AUTO, sessionPool('a', [], sessions)), null)
})

test('tie rotation remembers ended assignments and survives removing a model', () => {
  const sessions = [{ assignments: [decide([])], ended: true }]
  assert.equal(decide(sessions).model, 'm2')
  assert.equal(sessionPool('a', ['m3', 'm2'], sessions).next?.name, 'm3')
})

test('screens 15–17 preview, allocate and release the selected Codex model', () => {
  const codex = { id: 'codex', name: 'Codex' }
  const options = ['GPT-5.4', 'GPT-5.3-Codex', 'GPT-5.4 mini']
  const sessions: PoolSession[] = []
  const preview = () => sessionPool(codex.id, options, sessions)
  const first = resolveAssignment(codex, AUTO, preview())
  assert.ok(first)
  assert.equal(first.model, 'GPT-5.3-Codex')
  assert.equal(first.active, 0)
  assert.deepEqual(resolveAssignment(codex, AUTO, preview()), first)
  sessions.unshift({ assignments: [first] })
  assert.equal(preview().next?.name, 'GPT-5.4 mini')
  sessions[0].ended = true
  assert.equal(preview().next?.name, first.model)
  assert.equal(resolveAssignment(codex, 'unknown', preview()), null)
})
