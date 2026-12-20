import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultPool } from '../../src/features/modes/poolPreferences.ts'
import { schedule } from '../../src/features/bot/workerPool.ts'
import {
  act,
  byId,
  byPath,
  independent,
  localPrefs,
  readInput,
  reportExample,
  route,
  rowsOf,
  seed,
  tag,
  titleExample,
  todo,
  transition,
} from '../../src/features/bot/relayLogic.ts'

const choice = { projectId: null, worker: 'Codex' }
const dispatch = (state, request) => route(state, { botId: 'triage', choice, ...request })
const children = ({ batch, state }) => rowsOf(batch, state.sessions)
const identity = ({ sessionId, projectId, worker, model, path }) => ({
  sessionId,
  projectId,
  worker,
  model,
  path,
})
const approve = (revision) => ({ type: 'approve', revision })
const finish = { type: 'finish' }
const returned = { type: 'returned' }

test('本地模式默认无需 MCP，粘贴多项目报告时复用各自的会话、Agent 和模型', () => {
  assert.ok(Object.values(localPrefs.tools).every((tool) => !tool.lead && !tool.worker))
  const state = seed()
  const parsed = readInput(reportExample.join('\n'))
  assert.deepEqual(parsed.paths, reportExample)
  assert.deepEqual(parsed.titles, [])
  const result = dispatch(state, parsed)
  const rows = children(result)
  assert.deepEqual(rows.map(identity), state.sessions.map(identity))
  assert.ok(rows.every((s) => s.submitted && s.phase === 'review' && todo(s)))
  assert.ok(state.sessions.every((s) => !s.submitted && s.phase === 'ready'))
  assert.equal(result.state.serial, state.serial)
})

test('仅对已确认的一条下发修改，重复确认和重复回传均不重复执行', () => {
  const group = dispatch(seed(), { paths: reportExample })
  const [first, second] = children(group)
  assert.equal(transition(first, finish), first)
  assert.equal(transition(first, approve()), first)
  const state = act(group.state, [first.sessionId], approve(first.revision))
  const active = byId(first.sessionId, state.sessions)
  assert.equal(active.phase, 'fix')
  assert.equal(transition(active, approve(first.revision)), active)
  assert.equal(byId(second.sessionId, state.sessions), second)
  assert.equal(second.phase, 'review')
  const done = transition(active, finish)
  assert.equal(done.phase, 'done')
  assert.deepEqual(identity(done), identity(first))
  assert.equal(transition(done, finish), done)
  assert.deepEqual(
    done.history.map((h) => h.type),
    ['approve', 'result'],
  )
})

test('标题示例只派发两个分析任务，按项目分配会话，分析中禁止修改', () => {
  const parsed = readInput(titleExample)
  assert.deepEqual(parsed.titles, ['订单列表翻页后筛选条件丢失', '批量上传在第十个文件处中断'])
  const models = ['GPT-5.4', 'GPT-5.3-Codex', 'GPT-5.4 mini']
  const [first, second] = children(dispatch(seed(), { ...parsed, choice: { ...choice, models } }))
  assert.ok(models.includes(first.model) && models.includes(second.model))
  assert.deepEqual([first.projectId, second.projectId], ['orbit', 'nova'])
  assert.notEqual(first.sessionId, second.sessionId)
  assert.notEqual(first.model, second.model)
  for (const row of [first, second]) {
    assert.equal(row.phase, 'analysis')
    assert.equal(transition(row, approve(row.revision)), row)
    assert.equal(transition(row, finish), row)
    const review = transition(row, returned)
    assert.equal(review.phase, 'review')
    assert.ok(review.body.includes(review.plan))
    assert.equal(transition(review, finish), review)
    const fix = transition(review, approve(review.revision))
    assert.equal(fix.phase, 'fix')
    assert.deepEqual(identity(fix), identity(review))
    assert.equal(fix.sessionId, row.sessionId)
    assert.equal(fix.worker, choice.worker)
  }
})

test('独立会话生成 Markdown 后交给 Bot，确认后继续同一会话', () => {
  const state = independent(seed(), '购物车数量异常', { projectId: 'orbit', worker: 'OpenCode' })
  const row = state.sessions.at(-1)
  assert.equal(row.submitted, false)
  assert.equal(row.phase, 'analysis')
  const analyzed = act(state, [row.sessionId], returned)
  const ready = byId(row.sessionId, analyzed.sessions)
  assert.match(ready.path, /\.md$/)
  assert.ok(ready.body.includes(ready.sessionId))
  assert.equal(ready.phase, 'ready')
  assert.equal(transition(ready, approve(ready.revision)), ready)
  const group = dispatch(analyzed, readInput(ready.path))
  assert.deepEqual(group.added, [row.sessionId])
  assert.equal(group.state.sessions.length, analyzed.sessions.length)
  const [review] = children(group)
  assert.equal(review.phase, 'review')
  assert.equal(tag(review), '原会话')
  const done = transition(transition(review, approve(review.revision)), finish)
  assert.equal(done.phase, 'done')
  assert.deepEqual(identity(done), identity(ready))
})

test('上传文件即便同名且内容含真实会话 ID，也不能接管来源会话', () => {
  const state = seed()
  const origin = state.sessions[0]
  const file = { name: origin.path.split(/[\\/]/).at(-1), body: origin.body }
  const group = dispatch(state, {
    uploads: [file, file],
    choice: { ...choice, projectId: origin.projectId },
  })
  assert.equal(group.added.length, 1)
  const [row] = children(group)
  assert.equal(row.kind, 'external')
  assert.notEqual(row.sessionId, origin.sessionId)
  assert.equal(row.worker, choice.worker)
  assert.equal(row.phase, 'review')
  assert.equal(row.plan, origin.plan)
  const edited = act(group.state, group.batch.ids, approve(row.revision))
  assert.equal(byId(row.sessionId, edited.sessions).phase, 'fix')
  assert.equal(byId(origin.sessionId, edited.sessions), origin)
})

test('没有方案的外部文档先分析，未知项目需要明确指派', () => {
  const uploads = [{ name: 'notes.md', body: '# 登录超时\n## 根因\n令牌过期' }]
  const [row] = children(dispatch(seed(), { uploads }))
  assert.equal(row.phase, 'project')
  assert.ok(todo(row))
  assert.equal(transition(row, { type: 'assign', projectId: 'missing' }), row)
  assert.equal(transition(row, approve(row.revision)), row)
  const assigned = transition(row, { type: 'assign', projectId: 'nova' })
  assert.equal(assigned.phase, 'analysis')
  assert.equal(transition(assigned, approve(assigned.revision)), assigned)
  const review = transition(assigned, returned)
  assert.equal(review.phase, 'review')
  assert.ok(review.plan)
  assert.equal(review.body, uploads[0].body)
  assert.equal(review.sessionId, row.sessionId)
})

test('外部文档已有方案时，选定项目后仍需确认', () => {
  const uploads = [{ name: 'notes.md', body: '# 登录超时\n## 修改方案\n刷新令牌后重试' }]
  const [row] = children(dispatch(seed(), { uploads }))
  assert.equal(row.phase, 'project')
  assert.equal(transition(row, approve(row.revision)), row)
  const review = transition(row, { type: 'assign', projectId: 'nova' })
  assert.equal(review.phase, 'review')
  assert.equal(review.plan, '刷新令牌后重试')
  assert.equal(transition(review, finish), review)
  assert.equal(transition(review, approve(review.revision)).phase, 'fix')
})

test('修订期间不可修改，旧确认不能授权新方案', () => {
  const [review] = children(dispatch(seed(), { paths: [reportExample[0]] }))
  assert.equal(transition(review, { type: 'revise', content: ' ' }), review)
  const revision = transition(review, { type: 'revise', content: '补充并发场景' })
  assert.equal(revision.phase, 'analysis')
  assert.equal(transition(revision, approve(revision.revision)), revision)
  const updated = transition(revision, returned)
  assert.equal(updated.phase, 'review')
  assert.equal(updated.revision, review.revision + 1)
  assert.match(updated.plan, /补充并发场景/)
  assert.equal(transition(updated, approve(review.revision)), updated)
  const fix = transition(updated, approve(updated.revision))
  assert.equal(fix.phase, 'fix')
  assert.deepEqual(identity(fix), identity(review))
  assert.deepEqual(
    fix.history.map((h) => h.type),
    ['feedback', 'approve'],
  )
})

test('追加只加入新问题单，不打断正在修改的子会话，整次重复追加无副作用', () => {
  const [path, nextPath] = reportExample
  const initial = dispatch(seed(), { paths: [path, path] })
  const [first] = children(initial)
  const state = act(initial.state, [first.sessionId], approve(first.revision))
  const request = {
    appendTo: initial.batch.id,
    paths: [path, nextPath],
    titles: [first.title, '前端筛选失败', '1. 前端筛选失败。'],
  }
  const extended = dispatch(state, request)
  assert.equal(extended.batch.id, initial.batch.id)
  assert.equal(extended.state.batches.length, 1)
  assert.equal(extended.added.length, 2)
  assert.deepEqual(
    children(extended).map((s) => s.phase),
    ['fix', 'review', 'analysis'],
  )
  const again = dispatch(extended.state, request)
  assert.equal(again.state, extended.state)
  assert.deepEqual(again.added, [])
})

test('未关联路径、空文件和指定项目冲突不创建任务', () => {
  const state = seed()
  const result = dispatch(state, {
    paths: ['D:\\Other\\80632517.md', reportExample[0]],
    uploads: [{ name: 'empty.md', body: '  ' }],
    choice: { ...choice, projectId: 'nova' },
  })
  assert.equal(result.state, state)
  assert.equal(result.skipped.length, 3)
  assert.deepEqual(result.added, [])
})

test('首次混合粘贴原报告和对应标题，不重复派发', () => {
  const state = seed()
  const [origin] = state.sessions
  const result = dispatch(state, { paths: [origin.path], titles: [origin.title] })
  assert.deepEqual(result.added, [origin.sessionId])
})

test('两个上传文档同名而内容不同，单凭文件名不能选择任一会话', () => {
  const uploads = ['# 网络超时', '# 登录失败'].map((body) => ({ name: '问题.md', body }))
  const group = dispatch(seed(), { uploads })
  assert.equal(group.added.length, 2)
  assert.equal(byPath('问题.md', group.state.sessions), undefined)
  const result = dispatch(group.state, { paths: ['问题.md'] })
  assert.deepEqual(result.added, [])
  assert.equal(result.skipped.length, 1)
  assert.match(result.skipped[0], /匹配多份文档/)
})

test('外部报告即使文件名含项目关键词也先询问，另开批次时不能按文件名续接', () => {
  const uploads = [{ name: 'API报告.md', body: '# 问题\n## 修改方案\n核对登录凭据' }]
  const group = dispatch(seed(), { uploads })
  const [first] = children(group)
  assert.equal(first.projectId, null)
  assert.equal(first.phase, 'project')
  const state = act(group.state, [first.sessionId], { type: 'assign', projectId: 'orbit' })
  assert.equal(byPath('API报告.md', state.sessions), undefined)
  const bare = dispatch(state, { paths: ['API报告.md'] })
  assert.deepEqual(bare.added, [])
  assert.match(bare.skipped[0], /未关联/)
  const [second] = children(dispatch(state, { uploads }))
  assert.notEqual(second.sessionId, first.sessionId)
  assert.equal(second.phase, 'project')
  assert.equal(second.projectId, null)
})

test('按子 Agent 约束模型，同一模型可被多个会话占用', () => {
  for (const [worker, model] of [
    ['ZCode', 'GLM-5'],
    ['DeepSeek Harness', 'DeepSeek V4 Pro'],
    ['Claude Code', 'Claude Sonnet 4.6'],
    ['Codex', 'GPT-5.4'],
  ]) {
    const result = dispatch(seed(), {
      ...readInput(titleExample),
      choice: { worker, projectId: null, models: [model] },
    })
    assert.deepEqual(
      children(result).map((row) => row.model),
      [model, model],
    )
  }
})

test('轮询只使用 OpenCode 已启用的模型，名额释放后按顺序调度，原会话仍用原模型', () => {
  const dispatched = dispatch(seed(), {
    ...readInput(titleExample),
    choice: { worker: 'OpenCode', projectId: null },
  })
  const requests = children(dispatched).map(({ model, assignment, ...rest }) => ({
    ...rest,
    model: '',
  }))
  const pool = defaultPool()
  pool.limit = 1
  pool.config[0].enabled = false
  const [first, waiting] = schedule([], requests, pool)
  assert.equal(first.model, 'Claude Sonnet 4.6')
  assert.equal(first.phase, 'analysis')
  assert.equal(waiting.phase, 'queued')
  assert.equal(waiting.model, '')
  assert.equal(transition(waiting, returned), waiting)
  const [review, second] = schedule([first, waiting], [transition(first, returned), waiting], pool)
  assert.equal(second.phase, 'analysis')
  assert.equal(second.model, 'Gemini 3.1 Pro')
  const pending = schedule(
    [review, second],
    [transition(review, approve(review.revision)), second],
    pool,
  )
  assert.equal(pending[0].phase, 'queued')
  assert.equal(pending[0].waitingFor, 'fix')
  const [resumed] = schedule(pending, [pending[0], transition(second, returned)], pool)
  assert.equal(resumed.phase, 'fix')
  assert.equal(resumed.model, first.model)
})

test('OpenCode 还未达到总并发数时仍须遵守单模型的容量', () => {
  const pool = defaultPool()
  pool.config = [pool.config[0]]
  const result = dispatch(seed(), {
    titles: ['前端筛选异常', '前端卡顿', '后端登录超时'],
    choice: { worker: 'OpenCode', projectId: null },
  })
  const requests = children(result).map(({ model, assignment, ...rest }) => ({
    ...rest,
    model: '',
  }))
  const initial = schedule([], requests, pool)
  assert.deepEqual(
    initial.map((s) => s.phase),
    ['analysis', 'analysis', 'queued'],
  )
  const next = schedule(initial, [transition(initial[0], returned), ...initial.slice(1)], pool)
  assert.deepEqual(
    next.map((s) => s.phase),
    ['review', 'analysis', 'analysis'],
  )
})
