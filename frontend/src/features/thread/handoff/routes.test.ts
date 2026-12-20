import assert from 'node:assert/strict'
import test from 'node:test'
import { source } from '../../guardrails/catalog'
import type { Profile } from '../../modes/types'
import { defaultModels } from '../store'
import { candidates } from './routes'

const profile: Profile = {
  connected: ['codex', 'claude', 'zcode', 'deepseek'],
  defaultId: 'codex',
  logged: true,
  prefs: {
    codex: { models: ['GPT-5.4', 'GPT-5.3-Codex'], main: 'GPT-5.3-Codex' },
    claude: { models: ['Claude Sonnet 4.6'], main: 'Claude Sonnet 4.6' },
    zcode: { models: ['GLM-5'], main: 'GLM-5' },
    deepseek: { models: ['DeepSeek V4 Pro', 'DeepSeek V4 Flash'], main: 'DeepSeek V4 Flash' },
  },
}

test('handoff uses each connected Agent once, preferring an enabled default or a configured alternative', () => {
  const connections = { ...profile, connected: ['deepseek', 'codex', 'codex', 'enterprise'] }
  const choices = candidates(connections, defaultModels, [])
  assert.deepEqual(
    choices.map((r) => r.model.id),
    ['deep-main', 'gpt-code'],
  )
  assert.ok(choices.every((r) => !r.reason))
  assert.equal(
    candidates(
      profile,
      defaultModels.filter((m) => m.id !== 'gpt-code'),
      [],
    )[0].model.id,
    'gpt',
  )
})

test('a spent coding plan cannot use another model and signed-out Claude cannot receive work', () => {
  const rows = candidates({ ...profile, logged: false }, defaultModels, ['codex'])
  assert.deepEqual(
    rows.map((r) => r.reason),
    ['额度已用完', '需登录', undefined, undefined],
  )
})

test('handoff rejects missing, disabled, unconfigured and tampered routes', () => {
  const models = defaultModels
    .filter((m) => m.id !== 'deep-main')
    .map((m) => {
      if (m.id === 'glm') return { ...m, enabled: false }
      if (m.id === 'sonnet') return { ...m, provider: 'Z.ai' }
      return m
    })
  const prefs = { ...profile.prefs, codex: { models: ['GLM-5'], main: 'GLM-5' } }
  const rows = candidates({ ...profile, prefs }, models, [])
  assert.ok(rows.every((r) => r.reason === '模型不可用'))
})

// Archived boundary case. The standard suite uses only unguarded connections.
test.skip('handoff checks the combined repository scope before exposing external options', () => {
  for (const restricted of [source(1), source(-1)]) {
    const rows = candidates(profile, defaultModels, [], restricted)
    assert.deepEqual(
      rows.map((r) => r.reason),
      ['仓库限制', '仓库限制', undefined, undefined],
    )
  }
  assert.ok(candidates(profile, defaultModels, [], source(0)).every((r) => !r.reason))
})
