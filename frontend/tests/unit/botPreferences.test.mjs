import test from 'node:test'
import assert from 'node:assert/strict'
import {
  defaultPrefs,
  loadPrefs,
  savePrefs,
  prefsError,
  renderPrompt,
  isBotProfile,
} from '../../src/features/bot/botPreferences.ts'

const fresh = () => structuredClone(defaultPrefs)

test('defaults match the three visible cards and keep permissions separate', () => {
  const prefs = fresh()
  assert.equal(prefsError(prefs), '')
  assert.deepEqual(
    prefs.cards.filter((c) => c.visible).map((c) => c.id),
    ['dts', 'mr', 'query'],
  )
  assert.match(prefs.cards[0].text, /DTS 80632517、80632608/)
  assert.deepEqual(prefs.tools.dts, { lead: true, worker: false })
  assert.deepEqual(prefs.tools.gitlab, { lead: true, worker: true })
  assert.deepEqual(prefs.tools.github, { lead: false, worker: false })
  assert.deepEqual(prefs.tools.jira, { lead: false, worker: false })
})

test('agent, model, concurrency and tool grants are validated independently', () => {
  for (const field of ['lead', 'worker', 'leadModel', 'workerModel']) {
    assert.ok(prefsError({ ...fresh(), [field]: '不存在' }))
  }
  assert.ok(prefsError({ ...fresh(), leadModel: '自动轮询' }))
  for (const limit of [0, -1, 9, 1.5, '4', null]) assert.ok(prefsError({ ...fresh(), limit }))
  for (const limit of [1, 8]) assert.equal(prefsError({ ...fresh(), limit }), '')
  const prefs = fresh()
  for (const tool of Object.values(prefs.tools)) tool.lead = tool.worker = false
  assert.equal(prefsError(prefs), '')
  prefs.tools.github.worker = 'false'
  assert.ok(prefsError(prefs))
  delete prefs.tools.github
  assert.ok(prefsError(prefs))
})

test('prompts only accept role variables and insert literal values once', () => {
  assert.match(prefsError({ ...fresh(), leadPrompt: '查看 {{id}}' }), /主控.*{{id}}/)
  assert.match(prefsError({ ...fresh(), workerPrompt: '查看 {{ request }}' }), /子 Agent.*request/)
  assert.ok(prefsError({ ...fresh(), workerPrompt: '查看 {{project}' }))
  assert.ok(prefsError({ ...fresh(), leadPrompt: '  ' }))
  const rendered = renderPrompt('{{ id }} {{id}} {{title}} {{unknown}} {{toString}}', {
    id: '000123',
    title: '{{id}} $&',
  })
  assert.equal(rendered, '000123 000123 {{id}} $& {{unknown}} {{toString}}')
  assert.equal(renderPrompt('{{request}} {{tools}}', { request: '', tools: 0 }), ' 0')
})

test('cards retain order, permit empty lists or all hidden, and reject accidental duplicate IDs', () => {
  const prefs = fresh()
  prefs.cards.push(...['issue', 'spark'].map((icon) => ({ ...prefs.cards[0], icon, id: icon })))
  prefs.cards.forEach((c) => (c.visible = false))
  assert.equal(prefsError(prefs), '')
  prefs.cards.push({ ...prefs.cards[0] })
  assert.match(prefsError(prefs), /重复/)
  for (const field of ['text', 'title', 'icon', 'visible', 'id']) {
    assert.ok(prefsError({ ...prefs, cards: [{ ...prefs.cards[0], [field]: ' ' }] }))
  }
  assert.equal(prefsError({ ...prefs, cards: [] }), '')
})

test('valid settings persist, invalid changes do not overwrite them and blocked storage falls back safely', (t) => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else delete globalThis.localStorage
  })
  const store = new Map()
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  const p = loadPrefs()
  p.lead = 'Claude Code'
  p.worker = 'DeepSeek Harness'
  p.tools.dts.worker = true
  p.cards.reverse()
  p.cards[0].visible = true
  assert.equal(loadPrefs().cards[0].id, 'dts')
  assert.equal(savePrefs(p), true)
  assert.equal(savePrefs({ ...p, limit: 0 }), false)
  assert.deepEqual(loadPrefs(), p)
  const [key] = store.keys()
  for (const broken of ['{', 'null', '{}', JSON.stringify({ ...p, cards: [null] })]) {
    store.set(key, broken)
    assert.deepEqual(loadPrefs(), defaultPrefs)
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw Error('blocked')
    },
  })
  assert.deepEqual(loadPrefs(), defaultPrefs)
  assert.equal(savePrefs(p), false)
})

test('profile restore validates the name, id, prompts and example cards before display', () => {
  const valid = { id: 'a', name: '小汐', prefs: fresh() }
  assert.equal(isBotProfile(valid), true)
  for (const value of [
    null,
    {},
    { ...valid, id: '' },
    { ...valid, name: ' ' },
    { ...valid, prefs: { ...fresh(), cards: [null] } },
    { ...valid, prefs: { ...fresh(), leadPrompt: '{{id}}' } },
  ]) {
    assert.equal(isBotProfile(value), false)
  }
})
