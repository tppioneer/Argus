import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultProjects, defaultSessions } from '../thread/store'
import { workspaceCatalog, sessionPath } from './workspaces'
import {
  acknowledgeSend,
  decodeRecords,
  initial,
  isCodexImport,
  launch,
  matchingThreads,
  moveThreads,
  replies,
  reconcileThreads,
  type Thread,
} from './threads'

const inOrbit = (items: Thread[], history = false) =>
  items.filter((t) => t.p === 0 && t.hist === history)
const ids = (items: Thread[]) => items.map((t) => t.id)

test('07A–F gallery links restore preview, selection, undo, filter and menu independently', () => {
  const project = launch('#project')
  assert.equal(inOrbit(project.data).length, 5)
  assert.equal(inOrbit(project.data, true).length, 12)
  const preview = launch('#preview')
  assert.equal(preview.detail, 3)
  assert.equal(preview.data[3].hist, true)
  assert.deepEqual(launch('#history').checked, [3, 4])
  const moved = launch('#moved')
  assert.equal(moved.moved, true)
  assert.deepEqual(ids(inOrbit(moved.data)), [0, 1, 2, 3, 4, 5, 7])
  assert.equal(inOrbit(moved.data, true).length, 10)
  assert.equal(launch('#filter').menu, -2)
  const menu = launch('#menu')
  assert.equal(menu.menu, 4)
  assert.deepEqual(ids(matchingThreads(inOrbit(menu.data), menu.agent, '')), [1, 4, 7])
  assert.equal(preview.data[3].hist, true)
})

test('moving duplicate titles preserves identity and rank, clears pin and retains other projects', () => {
  const moved = moveThreads(initial, [3, 4], false)
  assert.equal(moved[3].title, moved[4].title)
  assert.notEqual(moved[3].a, moved[4].a)
  assert.deepEqual(ids(matchingThreads(inOrbit(moved), -1, 'token')), [3, 4])
  assert.deepEqual(ids(matchingThreads(inOrbit(moved), 0, ' FIX/TOKEN ')), [3])
  assert.deepEqual(ids(matchingThreads(inOrbit(moved), -1, 'CLAUDE', true)), [7, 4, 1])
  const pinned = { ...moved[3], pin: true }
  const withPin = moved.map((t) => (t.id === 3 ? pinned : t))
  assert.equal(matchingThreads(withPin, -1, '', true)[0].id, 3)
  const restored = moveThreads(withPin, [3], true)
  assert.equal(restored[3].pin, false)
  assert.equal(restored[3].rank, initial[3].rank)
  assert.equal(restored[3].hist, true)
  assert.equal(restored[4].hist, false)
  assert.equal(restored[17], initial[17])
  assert.equal(isCodexImport(initial[3]), true)
  assert.equal(isCodexImport(restored[3]), false)
})

test('only a successful reply promotes the original thread, retaining agent and prior messages', () => {
  const previous = initial[3]
  assert.equal(acknowledgeSend(initial, previous, 0, 0, ' '), null)
  const resumed = acknowledgeSend(initial, previous, 1, 1, ' 继续排查 ')
  assert.ok(resumed)
  assert.equal(resumed.id, previous.id)
  assert.equal(resumed.a, previous.a)
  assert.equal(resumed.p, previous.p)
  assert.equal(resumed.hist, false)
  assert.ok(resumed.rank < initial[0].rank)
  const next = acknowledgeSend([...initial, resumed], resumed, 1, 1, '开始修复')
  assert.ok(next)
  assert.ok(next.rank < resumed.rank)
  assert.deepEqual(replies(next), ['继续排查', '开始修复'])
  assert.deepEqual(replies(previous), [])
  const created = acknowledgeSend(initial, undefined, 2, 1, '新建测试')
  assert.ok(created)
  assert.equal(created.p, 2)
  assert.equal(created.a, 1)
  assert.equal(
    initial.some((t) => t.id === created.id),
    false,
  )
})

test('invalid cache records fall back to a valid list, valid moves survive round-trip', () => {
  const moved = moveThreads(initial, [3], false)
  assert.deepEqual(decodeRecords(JSON.stringify(moved)), moved)
  for (const value of [
    null,
    '[',
    '[]',
    JSON.stringify([...initial, initial[0]]),
    JSON.stringify([...initial, { ...initial[0], id: 50, p: -1 }]),
  ]) {
    assert.equal(decodeRecords(value), initial)
  }
})

test('project and thread deep links locate the owning project or use default', () => {
  assert.equal(launch('#p2-history').h, true)
  assert.equal(launch('#p2-history').p, 2)
  assert.equal(launch('#thread-19').p, 1)
  assert.equal(launch('#thread-19').detail, 19)
  assert.equal(launch('#thread-19').h, true)
  assert.equal(launch('#thread-99999').detail, -1)
  assert.equal(launch('#p99').p, 0)
})

test('project identity survives reordering, identical icons and edits to the project label', () => {
  const custom = { ...defaultProjects[0], name: 'Slate Desktop', id: 'custom-2' }
  const catalog = workspaceCatalog([custom, defaultProjects[1], defaultProjects[0]])
  assert.equal(catalog.index('web'), 0)
  assert.equal(catalog.index('api'), 1)
  assert.equal(catalog.visible(2), false)
  assert.equal(catalog.index(custom.id), 4)
  assert.equal(sessionPath(custom), sessionPath({ ...custom, name: '改名', icon: 3 }))
  assert.notEqual(sessionPath(custom), sessionPath(defaultProjects[0]))
})

test('project index follows creation, moves, archive, restore and deletion without counting duplicates', () => {
  const fresh = { ...defaultSessions[0], id: 'second-login' }
  const chats = [fresh, ...defaultSessions]
  const active = (rows: Thread[]) => inOrbit(rows.filter((t) => !t.inactive))
  const created = reconcileThreads(initial, chats)
  assert.equal(active(created).length, 6)
  const added = created.find((t) => t.workbenchId === fresh.id)!
  assert.equal(added.title, initial[0].title)
  const moved = moveThreads(created, [added.id], true)
  assert.equal(active(reconcileThreads(moved, chats)).length, 5)
  const archived = reconcileThreads(created, [{ ...fresh, archived: true }, ...defaultSessions])
  assert.equal(active(archived).length, 5)
  const restored = reconcileThreads(archived, chats)
  assert.equal(active(restored).length, 6)
  assert.equal(restored.find((t) => t.workbenchId === fresh.id)?.id, added.id)
  assert.equal(active(reconcileThreads(restored, defaultSessions)).length, 5)
})
