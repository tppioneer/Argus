import assert from 'node:assert/strict'
import test from 'node:test'
import { boundProject, canSendThread, threadScope } from '../../src/features/thread/guardedThread'
import { defaultModels, defaultProjects, defaultSessions } from '../../src/features/thread/store'

const [web, api, docs, kit] = defaultProjects
const [home, , , nova] = defaultSessions
const gpt = defaultModels.find((model) => model.id === 'gpt')!
const glm = defaultModels.find((model) => model.id === 'glm')!

test('workbench project binding survives reordering and never trusts custom paths or icons', () => {
  const custom = { ...web, id: 'mine' }
  assert.equal(boundProject(custom), -1)
  assert.equal(boundProject({ ...web, path: kit.path }), -1)
  assert.equal(boundProject({ ...web, icon: 1 }), 0)
  assert.equal(canSendThread(threadScope(home, { ...web, icon: 1 }), gpt), true)
  assert.equal(canSendThread(threadScope({ ...home, pid: docs.id }, docs), gpt), true)
  for (const scope of [
    threadScope(nova, { ...api, icon: 0 }),
    threadScope({ ...home, pid: kit.id }, kit),
    threadScope(home, { ...web, path: kit.path }),
    threadScope({ ...home, pid: custom.id }, custom),
    threadScope(nova, web),
    threadScope({ ...nova, pid: web.id }, web),
    threadScope(home, undefined),
  ]) {
    assert.equal(canSendThread(scope, gpt), false)
    assert.equal(canSendThread(scope, glm), true)
  }
})

test('workbench retains sensitive drafts and unresolved file origins through later turns', () => {
  const next = { ...home, id: 'new', draft: '继续分析' }
  const draftScope = threadScope(nova, api)
  const historyScope = threadScope({ ...next, draftScope }, web)
  for (const scope of [
    threadScope(next, web),
    historyScope,
    threadScope({ ...home, historyScope }, web),
    threadScope(home, web, true),
    threadScope({ ...home, messages: [{ role: 'u', text: '', files: ['web.md'] }] }, web),
  ]) {
    assert.equal(canSendThread(scope, gpt), false)
    assert.equal(canSendThread(scope, glm), true)
  }
  assert.equal(canSendThread(threadScope({ ...next, draft: '' }, web), gpt), true)
})

test('workbench only resolves enabled fixture connections, including on approved projects', () => {
  for (const model of [
    { ...glm, id: 'renamed' },
    { ...glm, provider: 'Other' },
    { ...glm, name: gpt.name },
    { ...glm, enabled: false },
  ]) {
    assert.equal(canSendThread(threadScope(home, web), model), false)
  }
  for (const model of defaultModels) {
    assert.equal(canSendThread(threadScope(home, web), model), model.enabled)
  }
})
