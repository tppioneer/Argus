import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, isCodexImport, moveThreads } from '../history/threads'
import { defaultProjects, defaultSessions, historyProject } from './store'
import { importedResults, linkedThread } from './search'
import { threadRoute } from './route'

test('project identity survives icon changes, and existing chat fixtures have stable history links', () => {
  for (const local of defaultSessions.filter((s) => !s.archived)) {
    const row = linkedThread(initial, local)
    assert.equal(row?.p, historyProject(local.pid))
    assert.equal(row?.title, local.title)
    assert.equal(linkedThread(initial, { ...local, title: '修改后的标题' }), row)
    assert.equal(linkedThread(initial, { ...local, id: 'another-id' }), undefined)
  }
  assert.equal(historyProject('a-new-project'), -1)
})
test('same-title imports remain independently searchable after a promotion and scope change', () => {
  const query = 'Token'
  const before = importedResults(initial, defaultProjects, query)
  assert.deepEqual(
    before.past.map((r) => r.id),
    [3, 4],
  )
  const hidden = importedResults(
    initial.filter((r) => !isCodexImport(r)),
    defaultProjects,
    query,
  )
  assert.deepEqual(
    hidden.past.map((r) => r.id),
    [4],
  )
  const moved = moveThreads(initial, [3], false)
  const after = importedResults(
    moved.filter((r) => !isCodexImport(r)),
    defaultProjects,
    query,
  )
  assert.deepEqual(
    after.active.map((r) => r.id),
    [3],
  )
  assert.deepEqual(
    after.past.map((r) => r.id),
    [4],
  )
})
test('thread links launch directly into the requested panel or dialog', () => {
  assert.equal(threadRoute('#models').view, 'models')
  assert.equal(threadRoute('#inbox').tray, true)
  for (const [key, type] of Object.entries({
    projects: 'projects',
    search: 'search',
    create: 'project',
    options: 'settings',
  }))
    assert.equal(threadRoute('#' + key).dialog?.type, type)
  assert.deepEqual(threadRoute('#unknown'), { dialog: null, view: 'chat', tray: false })
})
