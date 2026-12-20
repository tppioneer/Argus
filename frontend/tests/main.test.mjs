import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { openWorkspace } from '../dist/client/workspace.js'
import { createSync } from '../dist/client/sync.js'

const example = JSON.parse(readFileSync(new URL('../examples/walkthrough.json', import.meta.url)))
// One normal journey. Go runs the same checkpoint through a real SQLite database.
test('接入 Codex、分析、明确答题、批准、允许验证、保存并重新打开', async () => {
  let settings = {
    theme: 'system',
    sidebarCollapsed: false,
    lastProjectId: '',
    lastSessionId: '',
    lastModelId: '',
  }
  let workspace = ''
  const storage = {
    async LoadPreferences() {
      return structuredClone(settings)
    },
    async LoadWorkspace() {
      return workspace
    },
    async SavePreferences(value) {
      settings = structuredClone(value)
    },
    async SaveWorkspace(value) {
      workspace = value
    },
  }
  const app = await openWorkspace(storage)
  let view
  const sync = createSync(app.port, (state) => {
    view = state
  })
  await sync.connect()
  const commands = example.log.filter((entry) => entry.command)
  for (const [index, { command, result }] of commands.entries()) {
    if (index === 4) for (let i = 0; i < 4; i++) await app.tick('session-1')
    if (index === 5 || index === 7) await app.tick('session-1')
    assert.deepEqual(await app.port.dispatch(command), result)
  }
  await sync.connect()
  assert.deepEqual(view.snapshot, example.snapshot)
  const s = view.snapshot.sessions[0]
  const selected = {
    theme: 'dark',
    sidebarCollapsed: true,
    lastProjectId: s.projectId,
    lastSessionId: s.id,
    lastModelId: s.modelId,
  }
  await app.savePreferences(selected)
  sync.disconnect()
  const restored = await openWorkspace(storage)
  assert.deepEqual(restored.preferences, selected)
  assert.deepEqual((await restored.port.snapshot()).value, example.snapshot)
})
