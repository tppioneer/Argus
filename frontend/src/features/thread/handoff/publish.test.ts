import assert from 'node:assert/strict'
import test from 'node:test'
import {
  branchError,
  publishPrompt,
  publishReceipt,
  readPublishSettings,
  writePublishSettings,
} from './publish'
import type { PublishSettings } from './publish'

const project = { id: 'web', path: 'D:\\Projects\\orbit-web', name: 'Orbit', icon: 0 }
const source = 'feature/auth'
const settings: PublishSettings = { method: 'mr', target: 'release/1.2', rebase: true }

test('short Chinese and nested names are accepted, same-branch push is not a PR', () => {
  for (const target of ['main', 'release/1.2', '修复/授权回调-2', 'v1.0_RC1']) {
    assert.equal(branchError(target, 'mr', source), '')
  }
  assert.equal(branchError(source, 'push', source), '')
  assert.ok(branchError(source, 'mr', source))
  assert.ok(branchError('main', 'push', 'HEAD'))
})

test('reject unsafe and malformed branch input before creating a prompt', () => {
  for (const target of [
    '',
    ' ',
    'main ',
    '-f',
    '--force',
    '+main',
    'HEAD',
    'refs/heads/main',
    '/leading',
    'trailing/',
    'a//b',
    'a..b',
    'a/.b',
    'a/b.',
    'a/b.lock/c',
    '@',
    '@{1}',
    'a:b',
    'a\\b',
    'a?b',
    'a[b',
    'a*b',
    'a~1',
    '^main',
    'a;exit',
    'a&&echo',
    '$(echo)',
    'a"b',
    'a|b',
    'a\nb',
    'x\t',
    'a\u200b',
    '\u202eabc',
    'a\u3164',
    'x\u0000',
  ]) {
    assert.ok(branchError(target, 'push', source), target)
    assert.equal(publishPrompt({ method: 'push', target, rebase: false }, source), '')
  }
  assert.equal(publishPrompt(settings, 'invalid source'), '')
})

test('Agent generates the message without file hints or an attribution confirmation', () => {
  const push = publishPrompt({ method: 'push', target: '发布/1.0', rebase: false }, source)
  const mr = publishPrompt(settings, source)
  for (const prompt of [push, mr]) {
    assert.match(prompt, /当前分支为 feature\/auth/)
    assert.match(prompt, /预检.*本会话/)
    assert.match(prompt, /生成提交说明/)
    assert.match(prompt, /未纳入.*简要说明/)
    assert.doesNotMatch(prompt, /询问|等待确认|login-form|auth\.ts|env\.example|个文件|feat:/)
    assert.match(prompt, /禁止强推/)
  }
  assert.match(push, /git push.*origin\/发布\/1.0/)
  assert.doesNotMatch(push, /git mr|fetch|rebase/)
  assert.match(mr, /企业 git mr 向 release\/1.2 提 PR/)
  assert.doesNotMatch(mr, /git push/)
})

test('optional sync follows the selected target before committing in either mode', () => {
  for (const method of ['push', 'mr'] as const) {
    const changed = { method, target: 'release/test', rebase: true }
    const prompt = publishPrompt(changed, source)
    assert.match(
      prompt,
      /预检[\s\S]*git fetch.*origin\/release\/test.*rebase.*发生冲突，停止并报告[\s\S]*生成提交说明并提交/,
    )
    assert.doesNotMatch(publishPrompt({ ...changed, rebase: false }, source), /fetch|rebase/)
    assert.match(publishReceipt(changed, true), /未纳入.*保留在工作区/)
    assert.doesNotMatch(publishReceipt(changed, false), /未纳入/)
  }
})

test('settings use project id, path and source branch and reject malformed records', (t) => {
  const stored = new Map<string, string>()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  const storage = {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, raw: string) => {
      stored.set(key, raw)
    },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
  const extra = { ...settings, title: 'do not save' }
  assert.ok(writePublishSettings(project, source, extra))
  assert.deepEqual(readPublishSettings(project, source), settings)
  assert.equal(readPublishSettings({ ...project, id: 'other' }, source), undefined)
  assert.equal(readPublishSettings({ ...project, path: 'D:\\other' }, source), undefined)
  assert.equal(readPublishSettings(project, 'other'), undefined)
  const [key] = stored.keys()
  assert.deepEqual(JSON.parse(stored.get(key)!), settings)
  stored.set(key, JSON.stringify({ method: settings.method, target: settings.target }))
  assert.deepEqual(readPublishSettings(project, source), { ...settings, rebase: false })
  for (const value of [
    'bad json',
    'null',
    '{}',
    '[]',
    '{"method":"other","target":"main"}',
    '{"method":"push","target":"-f"}',
    '{"method":"mr","target":42}',
    JSON.stringify(extra),
    JSON.stringify({ ...settings, rebase: 'false' }),
    JSON.stringify({ ...settings, rebase: null }),
    JSON.stringify({ method: 'mr', target: source }),
  ]) {
    stored.set(key, value)
    assert.equal(readPublishSettings(project, source), undefined)
  }
  assert.equal(writePublishSettings(project, source, { ...settings, target: '-f' }), false)
  assert.ok(writePublishSettings(project, source, settings))
  const replacement: PublishSettings = { method: 'push', target: source, rebase: false }
  const persist = storage.setItem
  storage.setItem = () => {
    throw new Error('quota')
  }
  assert.equal(writePublishSettings(project, source, replacement), false)
  assert.deepEqual(readPublishSettings(project, source), replacement)
  storage.setItem = persist
  assert.ok(writePublishSettings(project, source, settings))
  assert.deepEqual(readPublishSettings(project, source), settings)
  Object.defineProperty(globalThis, 'localStorage', {
    get() {
      throw new Error('denied')
    },
  })
  assert.equal(readPublishSettings(project, source), undefined)
  assert.equal(writePublishSettings(project, source, replacement), false)
  assert.deepEqual(readPublishSettings(project, source), replacement)
})
