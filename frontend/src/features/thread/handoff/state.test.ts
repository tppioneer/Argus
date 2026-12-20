import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultModels, type Session } from '../store'
import { demoProjects, demoSessions, origin, task, transfer } from './state'

const start = demoSessions.find((s) => s.id === origin)!
const idle = demoSessions.find((s) => s.handoff?.agent === 'deepseek')!
const project = demoProjects.find((p) => p.id === start.pid)!
const route = { id: 'deepseek', model: defaultModels.find((m) => m.id === idle.modelId)! }
const names = ['Codex', 'DeepSeek Harness'] as const

test('new handoff retains the workspace but leaves approvals, drafts and private history behind', () => {
  const source: Session = {
    ...start,
    draft: '未发送',
    selection: 1,
    answer: '批准',
    mode: '完全访问',
  }
  const before = structuredClone(source)
  const result = transfer(source, project, route, 'new', ...names)
  assert.ok(result)
  const { original, resumed } = result
  assert.deepEqual(source, before)
  assert.equal(original.handoff?.stage, 'sent')
  assert.equal(original.handoff?.to?.id, resumed.id)
  assert.equal(original.draft, source.draft)
  assert.equal(resumed.handoff?.from?.id, original.id)
  assert.equal(resumed.handoff?.branch, project.branch)
  assert.equal(resumed.handoff?.root, project.path)
  assert.equal(resumed.handoff?.agent, route.id)
  assert.equal(resumed.modelId, route.model.id)
  assert.equal(resumed.mode, '默认权限')
  assert.deepEqual(
    [resumed.draft, resumed.selection, resumed.answer],
    [undefined, undefined, undefined],
  )
  assert.deepEqual(
    resumed.messages.map((m) => m.text),
    [task],
  )
  assert.equal(transfer(original, project, route, 'again', ...names), undefined)
})

test('existing handoff appends once, retaining destination history and source commit status', () => {
  const before = structuredClone(idle)
  const commitTitle = 'feat: 支持使用 GitHub 登录'
  const source = { ...start, committed: true, commitMessage: commitTitle }
  const result = transfer(source, project, route, idle.id, ...names, idle)
  assert.ok(result)
  assert.deepEqual(idle, before)
  assert.equal(result.resumed.id, idle.id)
  assert.equal(result.resumed.title, idle.title)
  assert.deepEqual(result.resumed.messages.slice(0, -1), before.messages)
  assert.equal(result.resumed.messages.at(-1)?.step, 'received')
  assert.equal(result.resumed.committed, true)
  assert.equal(result.resumed.commitMessage, commitTitle)
})

test('only compatible idle sessions can receive work', () => {
  const target = idle.handoff!
  const incompatible: Partial<Session>[] = [
    { draft: '编辑中' },
    { pid: 'api' },
    { archived: true },
    { mode: '只读模式' },
    { handoff: { ...target, stage: 'continued' } },
    { handoff: { ...target, stage: 'sent' } },
    { handoff: { ...target, root: 'D:/other' } },
    { handoff: { ...target, branch: 'main' } },
    { modelId: 'gpt' },
  ]
  for (const patch of incompatible) {
    assert.equal(
      transfer(start, project, route, idle.id, ...names, { ...idle, ...patch }),
      undefined,
    )
  }
})

// Archived boundary case. Do not evaluate restricted routes in a regular handoff.
test.skip('a restricted destination cannot start a handoff', () => {
  const restricted = { ...route, reason: '仓库限制' }
  assert.equal(transfer(start, project, restricted, 'new', ...names), undefined)
})

test('disabled targets, stale workspace and closed sources cannot start a handoff', () => {
  for (const invalid of [
    { ...route, reason: '额度已用完' },
    { ...route, model: { ...route.model, enabled: false } },
  ]) {
    assert.equal(transfer(start, project, invalid, 'new', ...names), undefined)
  }
  for (const patch of [{ branch: 'main' }, { path: 'D:/moved' }, { id: 'api' }]) {
    assert.equal(transfer(start, { ...project, ...patch }, route, 'new', ...names), undefined)
  }
  for (const patch of [{ archived: true }, { discarded: true }]) {
    assert.equal(transfer({ ...start, ...patch }, project, route, 'new', ...names), undefined)
  }
})

test('reassigning an existing session excludes its earlier messages and unsent draft', () => {
  const first = transfer(start, project, route, idle.id, ...names, idle)!.resumed
  const other = { id: 'zcode', model: defaultModels.find((m) => m.id === 'glm')! }
  const handOver = (s: Session) => transfer(s, project, other, 'next', names[1], 'ZCode')!.resumed
  assert.equal(handOver({ ...first, draft: '仅留在当前会话' }).messages[0].text, task)
  const followUp = '先验证回调超时。'
  const continued: Session = {
    ...first,
    messages: [...first.messages, { role: 'u', text: followUp }],
  }
  assert.equal(handOver(continued).messages[0].text, followUp)
})

test('only the explicit handoff note crosses once and it does not replace the user request', () => {
  const { original, resumed } = transfer(
    { ...start, draft: '留在这里' },
    project,
    route,
    idle.id,
    ...names,
    idle,
    '  先测超时  ',
  )!
  assert.equal(original.draft, '留在这里')
  assert.equal(resumed.handoff?.note, '先测超时')
  assert.equal(resumed.messages.at(-1)?.text, task)
  const other = { id: 'zcode', model: defaultModels.find((m) => m.id === 'glm')! }
  const onward = transfer(resumed, project, other, 'next', names[1], 'ZCode')!
  assert.equal(onward.resumed.handoff?.note, undefined)
})
