import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { openWorkspace } from '../dist/client/workspace.js'
import { codexReply } from '../dist/client/codexReply.js'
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
    assert(await sync.covers(result.value.seq))
    assert.deepEqual((await app.inspect(command)).receipt, result.value)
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

test('运行中排队与引导，确认后原会话按顺序处理下一轮', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const app = createMock()
  const state = async () => (await app.port.snapshot()).value.sessions[0]
  for (const entry of example.log.filter((e) => e.command).slice(0, 4)) {
    const result = await app.port.dispatch(entry.command)
    assert.equal(result.ok, true)
  }
  const { id: sessionId, turnId, threadId } = await state()
  const perform = async (command) => {
    const result = await app.port.dispatch({ sessionId, turnId, ...command })
    assert.equal(result.ok, true)
  }
  app.tick(sessionId)
  const next = '补充测试用例'
  await perform({ type: 'enqueue', commandId: 'queue', text: '补充测试' })
  await perform({ type: 'enqueue', commandId: 'priority', text: '先核对超时处理' })
  const [first, priority] = (await state()).queue
  await perform({ type: 'editQueued', commandId: 'edit', itemId: first.id, text: next })
  await perform({ type: 'moveQueued', commandId: 'move', itemId: priority.id, destination: first.id })
  assert.equal((await state()).queue[0].id, priority.id)
  await perform({ type: 'steer', commandId: 'now', itemId: priority.id })
  for (let i = 0; i < 3; i++) app.tick(sessionId)
  const waiting = await state()
  assert.equal(waiting.turnId, turnId)
  assert.equal(waiting.queue[0].text, next)
  assert.equal(waiting.messages.find((m) => m.guidance).text, '先核对超时处理')
  const { requestId, revision } = waiting.pending
  await perform({
    type: 'answer',
    commandId: 'confirm',
    requestId,
    revision,
    optionId: 'verify',
    replyOnly: true,
  })
  for (let i = 0; i < 3; i++) app.tick(sessionId)
  const second = await state()
  assert.notEqual(second.turnId, turnId)
  assert.equal(second.messages.at(-2).text, next)
  for (let i = 0; i < 4; i++) app.tick(sessionId)
  const finished = await state()
  assert.equal(finished.threadId, threadId)
  assert.equal(finished.status, 'completed')
  assert.equal(finished.messages.filter((m) => m.answer).length, 1)
  assert.equal(finished.messages.filter((m) => m.text === next).length, 1)
})

test('只读问答后在原线程生成报告并取得模拟路径', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const app = createMock()
  const commands = example.log.filter((e) => e.command).map((e) => e.command)
  for (const command of commands.slice(0, 4)) await app.port.dispatch(command)
  const { sessionId } = commands[3]
  for (let i = 0; i < 4; i++) app.tick(sessionId)
  await app.port.dispatch({ ...commands[4], replyOnly: true })
  for (let i = 0; i < 3; i++) app.tick(sessionId)
  const current = async () => (await app.port.snapshot()).value.sessions[0]
  const original = await current()
  const requested = await app.port.dispatch({
    type: 'generateReport',
    sessionId,
    previousTurnId: original.turnId,
    commandId: 'report',
  })
  app.tick(sessionId)
  const state = await current()
  const report = state.reports[0]
  assert.equal(report.threadId, original.threadId)
  assert.equal(report.turnId, requested.value.turnId)
  assert.equal(state.pending.reportId, report.id)
  const path = await app.port.dispatch({
    type: 'copyReportPath',
    sessionId,
    reportId: report.id,
    commandId: 'path',
  })
  assert.equal(path.value.path, report.path)
  assert.equal(state.changes.length, 0)
})

test('核对当前报告并从原分析轮进入单独的模拟修复轮', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const { proposalCommand } = await import('../dist/client/review.js')
  const app = createMock()
  const commands = example.log.filter((e) => e.command).map((e) => e.command)
  for (const command of commands.slice(0, 4)) await app.port.dispatch(command)
  const { sessionId } = commands[3]
  for (let i = 0; i < 4; i++) app.tick(sessionId)
  await app.port.dispatch(commands[4])
  app.tick(sessionId)
  const snapshot = (await app.port.snapshot()).value
  const source = snapshot.sessions[0]
  const command = proposalCommand(
    source,
    snapshot.projects[0],
    source.pending,
    'approve',
    'approve-ui',
  )
  assert.deepEqual(command.files, source.reports[0].files)
  const receipt = await app.port.dispatch(command)
  app.tick(sessionId, receipt.value.turnId)
  const repair = (await app.port.snapshot()).value.sessions[0]
  assert.equal(repair.threadId, source.threadId)
  assert.notEqual(repair.turnId, source.turnId)
  assert.equal(repair.pending.kind, 'command')
  assert.equal(repair.verification.status, 'notRun')
})

test('命令许可绑定本次修复，验证记录保存原始请求', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const { permissionCommand } = await import('../dist/client/review.js')
  const app = createMock()
  const commands = example.log.filter((e) => e.command).map((e) => e.command)
  for (const [i, command] of commands.slice(0, 7).entries()) {
    if (i === 4) for (let k = 0; k < 4; k++) app.tick('session-1')
    if (i === 5) app.tick('session-1')
    await app.port.dispatch(command)
  }
  app.tick('session-1')
  const source = (await app.port.snapshot()).value.sessions[0]
  const request = source.pending
  const command = permissionCommand(source, request, 'allowOnce', 'verification')
  assert.equal(command.command, request.command)
  assert.equal(command.cwd, request.cwd)
  await app.port.dispatch(command)
  const finished = (await app.port.snapshot()).value.sessions[0]
  assert.equal(finished.verification.status, 'passed')
  assert.deepEqual(finished.messages.at(-1).decision.request, request)
  assert.equal(finished.outcomes[0].turnId, request.turnId)
})

test('按原报告与修复轮次读取首个文件及验证记录', async () => {
  const { repairs, fileIn } = await import('../dist/client/results.js')
  const { projects, sessions } = example.snapshot
  const [result] = repairs(sessions[0], projects[0])
  assert.equal(result.turnId, sessions[0].turnId)
  assert.equal(result.report.id, sessions[0].reports[0].id)
  assert.deepEqual(fileIn(result, result.changes[0].path), sessions[0].changes[0])
  assert.equal(result.verification.status, 'passed')
})

test('按原始行号展示模拟修复中的替换行', async () => {
  const { lineDiff } = await import('../dist/client/results.js')
  const change = example.snapshot.sessions[0].changes[0]
  const diff = lineDiff(change)
  assert.equal(
    diff
      .filter((r) => r.kind !== 'added')
      .map((r) => r.text)
      .join('\n'),
    change.before,
  )
  assert.equal(
    diff
      .filter((r) => r.kind !== 'removed')
      .map((r) => r.text)
      .join('\n'),
    change.after,
  )
  assert.equal(diff.find((r) => r.kind === 'added').next, 9)
})

test('小汐串行派发两项分析，按项目和原会话收集方案', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const { projects } = await import('../dist/mock/fixture.js')
  const { progress } = await import('../dist/client/relay.js')
  const app = createMock()
  let n = 0
  async function send(command) {
    const result = await app.port.dispatch({ ...command, commandId: 'relay-' + ++n })
    assert(result.ok)
  }
  await send({ type: 'connect' })
  const items = projects
    .slice(0, 2)
    .map((p, i) => ({ source: ['登录回调超时', '账号关联异常'][i], projectId: p.id }))
  for (const p of projects.slice(0, 2)) await send({ type: 'openProject', path: p.path })
  await send({
    type: 'relaySubmit',
    modelId: 'GPT-5.4',
    text: items.map((i) => i.source).join('\n'),
    items,
  })
  const snapshot = async () => (await app.port.snapshot()).value
  assert.equal((await snapshot()).sessions.length, 1)
  for (const [i, item] of items.entries()) {
    const row = (await snapshot()).relay.batches[0].items[i]
    assert.equal(row.projectId, item.projectId)
    for (let j = 0; j < 4; j++) app.tick(row.sessionId, row.analysisTurnId)
  }
  const final = await snapshot()
  assert.equal(progress(final), '待确认 2 项')
  const { blockedDecisions, backgroundDecisions, requestKey } = await import(
    '../dist/client/attention.js'
  )
  const pending = backgroundDecisions(final)
  assert.equal(pending.length, 2)
  assert.deepEqual(blockedDecisions(final), new Set(pending.map(requestKey)))
  for (const row of final.relay.batches[0].items) {
    const session = final.sessions.find((s) => s.id === row.sessionId)
    assert.equal(session.pending.reportId, row.reportId)
    assert.equal(session.projectId, row.projectId)
  }
})

test('自动轮询按空闲名额分配，独立工作区保留各自的报告', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const { projects } = await import('../dist/mock/fixture.js')
  const { availableModel } = await import('../dist/client/pool.js')
  const app = createMock()
  const read = async () => (await app.port.snapshot()).value
  const project = projects[0]
  await app.port.dispatch({ commandId: 'connect', type: 'connect' })
  await app.port.dispatch({ commandId: 'choose', type: 'openProject', path: project.path })
  const forecast = availableModel(await read())
  const items = ['回调超时', '同邮箱验证', '取消授权'].map((source) => ({
    source,
    projectId: project.id,
  }))
  await app.port.dispatch({
    type: 'relaySubmit',
    commandId: 'parallel',
    modelId: 'auto',
    items,
    text: items.map((t) => t.source).join('\n'),
  })
  const first = await read()
  const jobs = first.relay.batches[0].items
  assert.equal(jobs[0].modelId, forecast)
  assert.equal(jobs[0].schedule.assigned.checks.at(-1).model, forecast)
  assert.deepEqual(jobs[2].schedule.waiting, [{ kind: 'capacity', limit: 2 }])
  assert.equal(new Set(first.sessions.map((s) => s.modelId)).size, 2)
  for (let i = 0; i < items.length; i++) {
    const row = (await read()).relay.batches[0].items[i]
    for (let step = 0; step < 4; step++) app.tick(row.sessionId, row.analysisTurnId)
  }
  const final = await read()
  assert.equal(new Set(final.sessions.map((s) => s.workspace.path)).size, 3)
  assert.equal(final.relay.batches[0].items[2].modelId, forecast)
  const log = final.relay.batches[0].items[2].schedule
  assert.deepEqual(log.waiting, jobs[2].schedule.waiting)
  assert.deepEqual(log.assigned.checks.at(-1), { kind: 'assigned', model: forecast })
  for (const s of final.sessions) assert.equal(s.reports[0].sessionId, s.id)
})

test('按来源移入 OpenCode 模拟历史，向 Codex 交接生成独立会话', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const { projects } = await import('../dist/mock/fixture.js')
  const app = createMock()
  const run = async (commandId, command) => {
    const reply = await app.port.dispatch({ ...command, commandId })
    assert(reply.ok)
    return reply.value
  }
  await run('codex', { type: 'connect' })
  await run('project', { type: 'openProject', path: projects[0].path })
  await run('index', { type: 'connectOpenCode', indexHistory: true })
  const history = (await app.port.snapshot()).value.sessions
  const source = history.find((s) => s.agentId === 'opencode')
  assert.equal(source.history, true)
  await run('move', { type: 'organize', ids: [source.id], action: 'moveIn' })
  const target = await run('new', {
    type: 'handoff',
    sessionId: source.id,
    previousTurnId: source.turnId,
    agentId: 'codex',
  })
  const sessions = (await app.port.snapshot()).value.sessions
  const s = sessions.find((s) => s.id === target.sessionId)
  assert.equal(s.handoff.from, source.id)
  assert.equal(s.agentId, 'codex')
  assert.notEqual(s.threadId, source.threadId)
  assert.equal(s.projectId, source.projectId)
})

test('仅归档并恢复完成的模拟会话，保留报告和结果', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const app = createMock({
    checkpoint: JSON.stringify({ ...example.memory, snapshot: example.snapshot }),
  })
  const source = example.snapshot.sessions[0]
  for (const action of ['archive', 'restore']) {
    const receipt = await app.port.dispatch({
      type: 'manageSpace',
      commandId: 'space-' + action,
      ids: [source.id],
      projectId: source.projectId,
      action,
    })
    assert.equal(receipt.value.affected, 1)
    const session = (await app.port.snapshot()).value.sessions[0]
    assert.equal(session.archived, action === 'archive')
    assert.deepEqual(session.outcomes, source.outcomes)
  }
})

test('当前会话保存提交目标并发送模拟提示词', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const app = createMock({
    checkpoint: JSON.stringify({ ...example.memory, snapshot: example.snapshot }),
  })
  const session = example.snapshot.sessions[0]
  const plan = { method: 'git mr', branch: 'origin/develop', sync: true }
  const result = await app.port.dispatch({
    type: 'quickCommit',
    commandId: 'git-message',
    sessionId: session.id,
    previousTurnId: session.turnId,
    plan,
  })
  assert.equal(result.value.sessionId, session.id)
  const state = (await app.port.snapshot()).value
  assert.deepEqual(Object.values(state.submissions), [plan])
  assert.match(state.sessions[0].messages.at(-2).text, /origin\/develop.*rebase.*git mr/s)
})

test('自建 Bot 各自保存输入示例和任务进度', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const { currentBot } = await import('../dist/client/bots.js')
  const app = createMock()
  const snapshot = async () => (await app.port.snapshot()).value
  const send = async (commandId, fields) => {
    const result = await app.port.dispatch({ commandId, ...fields })
    assert(result.ok)
  }
  await send('boot', { type: 'connect' })
  await send('bot', {
    type: 'createBot',
    host: 'codex',
    name: '登录助手',
    instructions: [
      { tools: ['GitHub'], text: '分发任务' },
      { tools: [], text: '分析问题' },
    ],
  })
  const bot = currentBot(await snapshot())
  const examples = bot.examples
  examples[1].title = '登录回归'
  await send('card', { type: 'saveExamples', id: bot.id, examples })
  await send('ask', {
    type: 'relaySubmit',
    botId: bot.id,
    modelId: 'GPT-5.4',
    text: '查看进度',
    items: [],
  })
  await send('home', { type: 'chooseBot', id: 'default' })
  const state = await snapshot()
  assert.equal(currentBot(state).name, '小汐')
  assert.equal(state.relay.batches[0].botId, bot.id)
  assert.equal(state.bots.profiles[1].examples[1].title, '登录回归')
})

test('从对话回复读取组件和复测脚本并恢复原消息', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const { sourceLanguage } = await import('../dist/client/sources.js')
  const app = createMock({
    checkpoint: JSON.stringify({ ...example.memory, snapshot: example.snapshot }),
  })
  const source = example.snapshot.sessions[0]
  const receipt = await app.port.dispatch({
    type: 'send',
    commandId: 'show-files',
    sessionId: source.id,
    previousTurnId: source.turnId,
    text: '这次涉及哪些代码文件？',
  })
  assert(receipt.ok)
  for (let i = 0; i < 3; i++) app.tick(source.id, receipt.value.turnId)
  const reopened = createMock({ checkpoint: app.dump() })
  const session = (await reopened.port.snapshot()).value.sessions[0]
  assert.equal(session.status, 'completed')
  const files = session.messages.at(-1).sources
  assert.deepEqual(
    files.map((f) => sourceLanguage(f.path)),
    ['TSX', 'PowerShell'],
  )
  assert.match(files[0].text, /export function Hero/)
  assert.match(files[1].text, /function Get-Median/)
})

test('从历史预览续聊后原线程和旧消息一起回到项目', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const { projects } = await import('../dist/mock/fixture.js')
  const { port } = createMock()
  for (const command of [
    { type: 'connect' },
    { type: 'openProject', path: projects[0].path },
    { type: 'connectOpenCode', indexHistory: true },
  ])
    assert((await port.dispatch({ ...command, commandId: command.type })).ok)
  const original = (await port.snapshot()).value.sessions.find((s) => s.agentId === 'codex')
  const { id, turnId, threadId, agentId, projectId, messages } = original
  const text = '继续确认如何恢复之前的页面'
  const receipt = await port.dispatch({
    type: 'send',
    commandId: 'continue',
    sessionId: id,
    previousTurnId: turnId,
    text,
    fromHistory: { projectId, threadId, agentId },
  })
  assert(receipt.ok)
  const next = (await port.snapshot()).value.sessions.find((s) => s.id === id)
  assert.equal(next.history, false)
  assert.equal(next.threadId, threadId)
  assert.equal(next.turnId, receipt.value.turnId)
  assert.deepEqual(next.messages.slice(0, messages.length), messages)
  assert.deepEqual(
    next.messages
      .slice(messages.length)
      .filter((m) => m.role === 'user')
      .map((m) => m.text),
    [text],
  )
})

test('Bot 积压时逐项释放，收齐结果后保留各项活动', async () => {
  const { createMock, projects } = await import('../dist/mock/index.js')
  const { botOverview } = await import('../dist/client/overview.js')
  const app = createMock({ agentStatus: 'connected' })
  const read = async () => (await app.port.snapshot()).value
  const overview = async () => botOverview(await read(), 'default')
  const items = ['登录回调', '取消登录', '邮箱验证', '重试提示', '切换租户'].map((source) => ({
    source,
    projectId: projects[0].id,
  }))
  await app.port.dispatch({ type: 'openProject', commandId: 'project', path: projects[0].path })
  await app.port.dispatch({
    type: 'relaySubmit',
    commandId: 'dispatch',
    modelId: 'auto',
    items,
    text: items.map((t) => t.source).join('\n'),
  })
  async function finish(index) {
    const { task } = (await overview()).tasks[index]
    for (let n = 0; n < 4; n++) app.tick(task.sessionId, task.analysisTurnId)
  }
  await finish(0)
  await finish(1)
  const paused = await overview()
  assert.equal(paused.waiting.length, 2)
  assert.deepEqual(
    paused.held.map((row) => row.index),
    [3, 4],
  )
  const { batchId, index } = paused.held[0]
  const released = await app.port.dispatch({
    type: 'relayRelease',
    commandId: 'go',
    botId: 'default',
    batchId,
    index,
  })
  assert(released.ok)
  assert.equal((await overview()).tasks[3].group, 'running')
  await finish(2)
  await finish(3)
  assert.equal((await overview()).tasks[4].group, 'running')
  await finish(4)
  const done = await overview()
  assert.equal(done.waiting.length, 5)
  assert.equal(done.recent[0].event.label, '方案 v1 待确认')
  const reopened = createMock({ checkpoint: app.dump(), pauseQueues: true })
  assert.deepEqual(botOverview((await reopened.port.snapshot()).value, 'default'), done)
})

test('已关联的独立报告收到补充要求后，原任务按新版等待核对', async () => {
  const { createMock, projects } = await import('../dist/mock/index.js')
  const { proposalCommand } = await import('../dist/client/review.js')
  const app = createMock({ agentStatus: 'connected' })
  const read = async () => (await app.port.snapshot()).value
  const project = projects[0]
  const send = async (command) => {
    const result = await app.port.dispatch(command)
    assert(result.ok)
    return result.value
  }
  await send({ commandId: 'open', type: 'openProject', path: project.path })
  const { sessionId } = await send({
    commandId: 'new',
    type: 'createSession',
    projectId: project.id,
    modelId: 'GPT-5.4',
  })
  const { turnId } = await send({
    commandId: 'ask',
    type: 'send',
    sessionId,
    previousTurnId: null,
    text: '分析登录回调',
  })
  for (let i = 0; i < 4; i++) app.tick(sessionId, turnId)
  const { requestId, revision } = (await read()).sessions[0].pending
  await send({
    commandId: 'answer',
    type: 'answer',
    sessionId,
    turnId,
    requestId,
    revision,
    optionId: 'verify',
  })
  app.tick(sessionId, turnId)
  const source = (await read()).sessions[0]
  const original = source.reports[0]
  await send({
    commandId: 'bind',
    type: 'relaySubmit',
    modelId: 'GPT-5.4',
    text: original.path,
    items: [{ source: original.path, projectId: project.id, reportId: original.id }],
  })
  const note = '只调整登录逻辑和页面，保留原有脚本'
  await send(proposalCommand(source, project, source.pending, { note }, 'revise'))
  const after = await read()
  const updated = after.sessions[0]
  const task = after.relay.batches[0].items[0]
  assert.equal(updated.reports.length, 2)
  assert.deepEqual(updated.reports[0], original)
  assert.equal(updated.pending.reportVersion, 2)
  assert.equal(updated.reports[1].replaces.note, note)
  assert.equal(task.reportId, updated.pending.reportId)
  assert.equal(task.sessionId, source.id)
  assert.equal(updated.changes.length, 0)
})

test('按批次汇总已完成的修复轮次、变更文件与测试记录', async () => {
  const { batchOverview } = await import('../dist/client/overview.js')
  const { batchMarkdown } = await import('../dist/client/batchResults.js')
  const state = example.snapshot
  const session = state.sessions[0]
  const outcome = session.outcomes[0]
  const batch = {
    id: 'login',
    text: session.title,
    reply: '已关联原会话',
    items: [
      {
        projectId: session.projectId,
        sessionId: session.id,
        modelId: session.modelId,
        reportId: outcome.reportId,
        source: session.reports[0].path,
      },
    ],
  }
  const text = batchMarkdown(state, batchOverview(state, batch).rows)
  assert(text.includes(session.id))
  assert(text.includes(outcome.turnId))
  assert(text.includes(outcome.verification.output))
  assert.deepEqual(
    text.split('\n').filter((line) => line.startsWith('- ')),
    outcome.changes.map((file) => '- ' + file.path),
  )
})

test('Bot 按项目分步派发两个标题，在同一批次完成自动轮询', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const { projects } = await import('../dist/mock/fixture.js')
  const app = createMock()
  const send = async (commandId, command) => {
    const result = await app.port.dispatch({ commandId, ...command })
    assert(result.ok)
  }
  await send('connect', { type: 'connect' })
  for (const p of projects.slice(0, 2)) await send(p.id, { type: 'openProject', path: p.path })
  const items = [
    { source: '导出 CSV 时列顺序错误', projectId: '' },
    { source: '小屏幕下表头遮挡第一行', projectId: 'orbit' },
  ]
  await send('first', {
    type: 'relaySubmit',
    modelId: 'auto',
    deferUnassigned: true,
    text: items.map((i) => i.source).join('\n'),
    items,
  })
  const batch = async () => (await app.port.snapshot()).value.relay.batches[0]
  const first = await batch()
  assert.equal(first.items[1].schedule.assigned.checks.at(-1).model, first.items[1].modelId)
  await send('assign', {
    type: 'relayProject',
    botId: 'default',
    batchId: first.id,
    index: 0,
    projectId: 'nova',
  })
  const assigned = await batch()
  assert.deepEqual(
    assigned.items.map((t) => t.projectId),
    ['nova', 'orbit'],
  )
  assert.equal(assigned.items[1].sessionId, first.items[1].sessionId)
  for (const item of assigned.items) {
    assert(item.analysisTurnId)
    for (let step = 0; step < 4; step++) app.tick(item.sessionId, item.analysisTurnId)
  }
  assert((await batch()).items.every((item) => item.reportId))
})

test('两个 Agent 各自按轮询池派发，OpenCode 空位释放后接续下一项', async () => {
  const { createMock, projects } = await import('../dist/mock/index.js')
  const { openCodeModels, automaticModel } = await import('../dist/client/agents.js')
  const service = createMock({ agentStatus: 'connected' })
  const send = async (commandId, command) => {
    const result = await service.port.dispatch({ commandId, ...command })
    assert(result.ok)
  }
  const read = async () => (await service.port.snapshot()).value
  await send('open', { type: 'openProject', path: projects[0].path })
  await send('agent', { type: 'connectOpenCode', indexHistory: false })
  await send('pools', {
    type: 'poolSave',
    enabled: (await read()).codex.models,
    limit: 2,
    openCode: { enabled: openCodeModels, limit: 1 },
  })
  for (const agent of ['opencode', 'codex']) {
    const titles = agent === 'opencode' ? ['登录回调超时', '清理过期令牌'] : ['登录页样式']
    await send(agent, {
      type: 'relaySubmit',
      text: titles.join('\n'),
      modelId: automaticModel(agent),
      items: titles.map((source) => ({ projectId: projects[0].id, source })),
    })
  }
  const start = await read()
  const [first, queued] = start.relay.batches[0].items
  assert.equal(first.modelId, openCodeModels[0])
  assert.equal(queued.schedule.waiting[0].kind, 'capacity')
  assert.equal(start.relay.batches[1].items[0].modelId, start.codex.models[0])
  assert.deepEqual(
    start.sessions.map((s) => s.agentId),
    ['codex', 'opencode'],
  )
  for (let step = 0; step < 4; step++) service.tick(first.sessionId, first.analysisTurnId)
  const next = await read()
  assert.equal(next.relay.batches[0].items[1].modelId, openCodeModels[1])
  assert.equal(next.openCode.pool.last, openCodeModels[1])
  assert.equal(next.pool.last, start.codex.models[0])
  assert.equal(new Set(next.sessions.map((s) => s.workspace.path)).size, 3)
})

test('独立会话确认轮询后结束只读分析，等待中的下一条任务获得名额', async () => {
  const { createMock, projects } = await import('../dist/mock/index.js')
  const service = createMock({ agentStatus: 'connected' })
  const send = async (commandId, command) => {
    const result = await service.port.dispatch({ ...command, commandId })
    assert(result.ok)
    return result.value
  }
  const projectId = projects[0].id
  await send('open', { type: 'openProject', path: projects[0].path })
  await send('save', { type: 'poolSave', enabled: ['GPT-5.4', 'GPT-5.3-Codex'], limit: 1 })
  const first = await send('first', { type: 'startAuto', projectId, text: '检查登录超时' })
  const second = await send('second', { type: 'startAuto', projectId, text: '检查注册验证码' })
  await send('release', { type: 'endAuto', sessionId: first.sessionId, turnId: first.turnId })
  const restored = createMock({ checkpoint: service.dump() })
  const { sessions } = (await restored.port.snapshot()).value
  const released = sessions.find((s) => s.id === first.sessionId)
  const active = sessions.find((s) => s.id === second.sessionId)
  assert.equal(released.status, 'stopped')
  assert.equal(released.messages[0].text, '检查登录超时')
  assert.equal(active.status, 'running')
  assert.equal(active.modelId, 'GPT-5.3-Codex')
  assert.equal(active.messages[0].text, '检查注册验证码')
})

test('同项目两条自动会话使用独立工作区，批准后仅更新所属分支，重开保留绑定', async () => {
  const { createMock, projects } = await import('../dist/mock/index.js')
  const { proposalCommand, permissionCommand } = await import('../dist/client/review.js')
  const service = createMock({ agentStatus: 'connected' })
  const send = async (command) => {
    const response = await service.port.dispatch(command)
    assert(response.ok)
    return response.value
  }
  const read = async () => (await service.port.snapshot()).value
  const project = projects[0]
  await send({ type: 'openProject', path: project.path, commandId: 'open' })
  const start = (commandId, text) =>
    send({
      commandId,
      type: 'startAuto',
      projectId: project.id,
      text,
      isolated: true,
    })
  const first = await start('login', '分析登录回调')
  const second = await start('email', '分析邮箱校验')
  const pair = (await read()).sessions
  assert.equal(pair.filter((s) => s.status === 'running').length, 2)
  assert.equal(new Set(pair.map((s) => s.modelId)).size, 2)
  for (const s of pair) {
    assert.equal(s.workspace.branch, 'argus/' + s.id)
    assert.equal(s.workspace.path, 'C:\\ArgusMock\\worktrees\\' + s.id)
    assert.equal(s.workspace.baseRevision, project.baseRevision)
  }
  const session = async () => (await read()).sessions.find((s) => s.id === first.sessionId)
  const { sessionId, turnId } = first
  for (let i = 0; i < 4; i++) service.tick(sessionId, turnId)
  const { requestId, revision } = (await session()).pending
  await send({
    type: 'answer',
    commandId: 'verify',
    sessionId,
    turnId,
    requestId,
    revision,
    optionId: 'verify',
  })
  service.tick(sessionId, turnId)
  const proposal = await session()
  const repair = await send(
    proposalCommand(proposal, proposal.workspace, proposal.pending, 'approve', 'approve'),
  )
  service.tick(sessionId, repair.turnId)
  const changed = await session()
  assert.equal(changed.pending.cwd, proposal.workspace.path)
  await send(permissionCommand(changed, changed.pending, 'allowOnce', 'test'))
  const restored = createMock({ checkpoint: service.dump() })
  const state = (await restored.port.snapshot()).value
  const done = state.sessions.find((s) => s.id === sessionId)
  assert.equal(done.verification.status, 'passed')
  assert.deepEqual(done.workspace, changed.workspace)
  assert.notEqual(done.workspace.baseRevision, project.baseRevision)
  assert.deepEqual(state.projects[0], project)
  assert.deepEqual(
    state.sessions.find((s) => s.id === second.sessionId),
    pair.find((s) => s.id === second.sessionId),
  )
})

test('移交始终新建会话，已有线程保持不变，保留报告引用和备注', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const { currentChoice } = await import('../dist/client/handoff.js')
  const { projects } = await import('../dist/mock/fixture.js')
  const service = createMock({ agentStatus: 'connected' })
  const send = async (commandId, command) => {
    const reply = await service.port.dispatch({ ...command, commandId })
    assert(reply.ok)
    return reply.value
  }
  const read = async () => (await service.port.snapshot()).value
  await send('project', { type: 'openProject', path: projects[0].path })
  const { sessionId, turnId } = await send('question', {
    type: 'startAuto',
    projectId: projects[0].id,
    text: '检查登录回调',
  })
  for (let step = 0; step < 4; step++) service.tick(sessionId, turnId)
  const { requestId, revision } = (await read()).sessions[0].pending
  await send('choose', {
    type: 'answer',
    sessionId,
    turnId,
    requestId,
    revision,
    replyOnly: true,
    optionId: 'verify',
  })
  for (let step = 0; step < 3; step++) service.tick(sessionId, turnId)
  const report = await send('report', { type: 'generateReport', sessionId, previousTurnId: turnId })
  service.tick(sessionId, report.turnId)
  const source = (await read()).sessions[0]
  assert.equal(source.pending.kind, 'proposal')
  await send('add-agent', { type: 'connectOpenCode', indexHistory: true })
  const existing = (await read()).sessions.find(
    (s) => s.agentId === 'opencode' && s.projectId === source.projectId,
  )
  await send('move-thread', { type: 'organize', action: 'moveIn', ids: [existing.id] })
  const target = (await read()).sessions.find(s=>s.id===existing.id)
  const note = '先补充回调测试'
  const received = await send('pass-on', {
    type: 'handoff',
    sessionId: source.id,
    previousTurnId: source.turnId,
    agentId: 'opencode',
    note,
    summaryOnly: true,
  })
  assert.notEqual(received.sessionId, target.id)
  const restored = createMock({ checkpoint: service.dump() })
  const { sessions } = (await restored.port.snapshot()).value
  const active = sessions.find((s) => s.id === received.sessionId)
  assert.notEqual(active.threadId, target.threadId)
  assert.deepEqual(sessions.find(s => s.id === target.id), target)
  assert.equal(active.messages[0].transfer.summaryOnly, true)
  const record = active.messages.find((m) => m.transfer).transfer
  assert.equal(record.note, note)
  assert.equal(record.from, source.id)
  assert.equal(record.reportId, source.reports.at(-1).id)
  assert.equal(currentChoice(active), 'verify')
  assert.equal(active.pending, null)
  assert.deepEqual(
    sessions.find((s) => s.id === source.id),
    source,
  )
})

test('从独立工作区交接到新的 OpenCode 分支，保留来源问题', async () => {
  const { createMock, projects } = await import('../dist/mock/index.js')
  const service = createMock({ agentStatus: 'connected' })
  const send = async (commandId, command) => {
    const reply = await service.port.dispatch({ ...command, commandId })
    assert(reply.ok)
    return reply.value
  }
  const project = projects[0]
  await send('open', { type: 'openProject', path: project.path })
  await send('connect', { type: 'connectOpenCode', indexHistory: false })
  const { sessionId, turnId } = await send('ask', {
    type: 'startAuto',
    isolated: true,
    projectId: project.id,
    text: '分析同邮箱登录回调',
  })
  for (let i = 0; i < 4; i++) service.tick(sessionId, turnId)
  const received = await send('handover', {
    type: 'handoff',
    agentId: 'opencode',
    sessionId,
    previousTurnId: turnId,
  })
  const { sessions } = (await service.port.snapshot()).value
  const source = sessions.find((s) => s.id === sessionId)
  const target = sessions.find((s) => s.id === received.sessionId)
  assert.equal(source.pending.kind, 'question')
  assert.equal(target.pending, null)
  assert.equal(target.workspace.branch, 'argus/' + target.id)
  assert.notEqual(target.workspace.path, source.workspace.path)
  assert.equal(target.workspace.baseRevision, project.baseRevision)
  assert.equal(target.messages[0].transfer.branch, source.workspace.branch)
})

test('交接后在原会话完成验证，重开只读回看保留当时的轮次、消息和验证状态', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const { readOrigin } = await import('../dist/client/handoff-history.js')
  const { permissionCommand } = await import('../dist/client/review.js')
  const app = createMock()
  const commands = example.log.filter((e) => e.command).map((e) => e.command)
  for (const [i, command] of commands.slice(0, 7).entries()) {
    if (i === 4) for (let k = 0; k < 4; k++) app.tick('session-1')
    if (i === 5) app.tick('session-1')
    assert((await app.port.dispatch(command)).ok)
  }
  app.tick('session-1')
  const source = (await app.port.snapshot()).value.sessions[0]
  assert.equal(source.pending.kind, 'command')
  assert(
    (
      await app.port.dispatch({
        commandId: 'connect-second',
        type: 'connectOpenCode',
        indexHistory: false,
      })
    ).ok,
  )
  const next = await app.port.dispatch({
    commandId: 'move-task',
    type: 'handoff',
    agentId: 'opencode',
    sessionId: source.id,
    previousTurnId: source.turnId,
  })
  assert(next.ok)
  assert(
    (await app.port.dispatch(permissionCommand(source, source.pending, 'allowOnce', 'verify-old')))
      .ok,
  )
  const restored = createMock({ checkpoint: app.dump() })
  const state = (await restored.port.snapshot()).value
  const origin = state.sessions.find((s) => s.id === source.id)
  const target = state.sessions.find((s) => s.id === next.value.sessionId)
  assert.equal(origin.verification.status, 'passed')
  const history = readOrigin(
    state,
    target,
    target.messages.find((m) => m.transfer),
  )
  assert.deepEqual(
    history.messages.map((m) => m.text),
    source.messages.map((m) => m.text),
  )
  assert.equal(history.result.turnId, source.turnId)
  assert.deepEqual(history.result.changes, source.changes)
  assert.equal(history.result.status, 'waiting')
  assert.equal(history.result.verification.status, 'notRun')
})

test('核对独立工作区后归档清理，重开后在新工作区恢复原会话', async () => {
  const { createMock, projects } = await import('../dist/mock/index.js')
  const app = createMock({ agentStatus: 'connected' })
  const projectId = projects[0].id
  await app.port.dispatch({ type: 'openProject', commandId: 'open', path: projects[0].path })
  const { sessionId, turnId } = (
    await app.port.dispatch({
      type: 'startAuto',
      commandId: 'read',
      projectId,
      isolated: true,
      text: '分析登录回调',
    })
  ).value
  await app.port.dispatch({ type: 'endAuto', commandId: 'done', sessionId, turnId })
  const original = (await app.port.snapshot()).value.sessions[0]
  const { branch, path, baseRevision } = original.workspace
  const manage = { type: 'manageSpace', projectId, ids: [sessionId] }
  const result = await app.port.dispatch({
    ...manage,
    commandId: 'clean',
    action: 'cleanup',
    targets: [{ sessionId, branch, path, baseRevision }],
  })
  assert.equal(result.value.reclaimed, 1)
  const reopened = createMock({ checkpoint: app.dump() })
  const archived = (await reopened.port.snapshot()).value.sessions[0]
  assert(archived.archived && archived.reclaimed)
  assert.equal(archived.workspace, undefined)
  assert.equal(archived.archivedBranch, branch)
  await reopened.port.dispatch({ ...manage, commandId: 'restore', action: 'restore' })
  const restored = (await reopened.port.snapshot()).value.sessions[0]
  assert.equal(restored.threadId, original.threadId)
  assert.deepEqual(restored.messages.slice(0, -1), original.messages)
  assert.equal(restored.archivedBranch, undefined)
  assert.equal(restored.workspace.branch, 'argus/' + sessionId + '-restored')
})

test('仅保存推送配置并重开，当前会话单击复用原目标及提示词', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const { submission, changedFiles } = await import('../dist/client/actions.js')
  const app = createMock({
    checkpoint: JSON.stringify({ ...example.memory, snapshot: example.snapshot }),
  })
  const snapshot = (await app.port.snapshot()).value
  const session = snapshot.sessions[0]
  const branch = snapshot.projects.find((p) => p.id === session.projectId).branch
  const command = { type: 'quickCommit', sessionId: session.id, previousTurnId: session.turnId }
  const plan = { method: 'git push', branch: 'review/github-login', sync: false }
  assert.equal(changedFiles(snapshot, session), session.changes.length)
  const saved = await app.port.dispatch({
    ...command,
    commandId: 'save-submit',
    saveOnly: true,
    plan,
  })
  assert(saved.ok)
  const reopened = createMock({ checkpoint: app.dump() })
  assert.deepEqual((await reopened.port.snapshot()).value.sessions, snapshot.sessions)
  const result = await reopened.port.dispatch({ ...command, commandId: 'send-submit' })
  assert(result.ok)
  const messages = (await reopened.port.snapshot()).value.sessions[0].messages
  assert.equal(messages.length, session.messages.length + 2)
  assert.deepEqual(messages.at(-2).submission, plan)
  assert.equal(messages.at(-2).text, submission(plan, branch))
  assert.match(messages.at(-1).text, /origin\/review\/github-login/)
})

test('会话重开后按已选应用显示访问地址、Markdown 路径和消息附带的脚本', async () => {
  const { createMock, projects } = await import('../dist/mock/index.js')
  const { replyParts, previewNotice } = await import('../dist/client/links.js')
  const app = createMock({ agentStatus: 'connected' })
  const apps = { web: 'Google Chrome', md: 'Visual Studio Code' }
  await app.port.dispatch({ type: 'openWith', commandId: 'tools', apps })
  await app.port.dispatch({ type: 'openProject', commandId: 'open', path: projects[0].path })
  const { sessionId, turnId } = (
    await app.port.dispatch({
      type: 'startAuto',
      commandId: 'ask',
      projectId: projects[0].id,
      text: '复测脚本和报告放在哪？把本机和局域网的访问地址也发我。',
    })
  ).value
  for (let i = 0; i < 4; i++) await app.tick(sessionId, turnId)
  const reopened = createMock({ checkpoint: app.dump() })
  const state = (await reopened.port.snapshot()).value
  assert.deepEqual(state.openWith, apps)
  const reply = state.sessions.find((s) => s.id === sessionId).messages.find((m) => m.site)
  assert.equal(reply.site.lan, 'http://192.168.1.36:5173')
  assert.match(
    previewNotice(state.openWith, 'web', reply.site.local),
    /Google Chrome .*127\.0\.0\.1:5173/,
  )
  const parts = replyParts(reply)
  const doc = parts.find((p) => p.kind === 'md')
  assert.match(
    previewNotice(state.openWith, doc.kind, doc.target),
    /Visual Studio Code .*首屏复测\.md/,
  )
  const script = parts.find((p) => p.kind === 'source')
  assert.equal(reply.sources[script.source].path, script.target)
  assert.match(reply.sources[script.source].text, /Get-Median/)
})

test('重开首屏性能回复，图表、数据表、CSV 和流程图沿用原消息数据', async () => {
  const { createMock, projects } = await import('../dist/mock/index.js')
  const { statistics, measurements, csv, mermaid } = await import('../dist/client/performance.js')
  const app = createMock({ agentStatus: 'connected' })
  await app.port.dispatch({ type: 'openProject', commandId: 'open', path: projects[0].path })
  const { sessionId, turnId } = (
    await app.port.dispatch({
      type: 'startAuto',
      commandId: 'ask',
      projectId: projects[0].id,
      text: '首页打开有点慢，帮我优化首屏加载，对比一下改动前后的效果。',
    })
  ).value
  for (let i = 0; i < 3; i++) await app.tick(sessionId, turnId)
  const restored = createMock({ checkpoint: app.dump() })
  const state = (await restored.port.snapshot()).value
  const message = state.sessions.find((s) => s.id === sessionId).messages.at(-1)
  const { runs, tools } = message.rich
  assert.equal(runs.length, 7)
  assert.deepEqual(statistics(runs), { before: '3.20', after: '1.84', drop: '42.5' })
  assert.match(message.text, /42\.5%/)
  assert.equal(tools.length, 4)
  assert.match(message.sources[tools[0].source].text, /fetchPriority="high"/)
  assert.match(tools[2].output, /1\.84 s/)
  assert.deepEqual(measurements(runs)[2], ['3', '3.20', '1.84', '1.36'])
  assert.equal(csv(runs).split('\r\n')[3], '3,3.20,1.84,1.36')
  assert.match(mermaid(message.rich), /小屏示例\| C\[hero-800.webp\]/)
})

test('设置中心一次保存主题、摘要、默认应用和项目偏好并重开', async () => {
  const { settingsDraft, settingsChanges } = await import('../dist/client/settings.js')
  let prefs = {
    theme: 'system',
    continuousSummary: false,
    sidebarCollapsed: false,
    lastProjectId: '',
    lastSessionId: '',
    lastModelId: '',
  }
  let data = ''
  const store = {
    async LoadPreferences() {
      return prefs
    },
    async LoadWorkspace() {
      return data
    },
    async SaveSettings(p, checkpoint) {
      prefs = p
      data = checkpoint
    },
  }
  const app = await openWorkspace(store)
  const initial = settingsDraft((await app.port.snapshot()).value, app.preferences)
  const edited = structuredClone(initial)
  edited.theme = 'dark'
  edited.continuousSummary = true
  edited.apps.web = 'Google Chrome'
  edited.desktop.displayName = '林晓'
  edited.desktop.historyExpanded = true
  edited.desktop.defaultModel = 'GPT-5.4'
  const seq = await app.saveSettings(
    { ...prefs, theme: edited.theme, continuousSummary: true },
    settingsChanges(initial, edited),
  )
  const restored = await openWorkspace(store)
  const snapshot = (await restored.port.snapshot()).value
  assert.equal(seq, snapshot.seq)
  assert.deepEqual(settingsDraft(snapshot, restored.preferences), edited)
})

test('新建项目并在整理侧栏后按消息正文找到原历史记录', async () => {
  const { createMock } = await import('../dist/mock/index.js')
  const { searchSessions } = await import('../dist/client/catalog.js')
  const service = createMock({ agentStatus: 'connected' })
  const send = async (commandId, command) => {
    const reply = await service.port.dispatch({ ...command, commandId })
    assert(reply.ok)
    return reply.value
  }
  await send('connect', { type: 'connectOpenCode', indexHistory: true })
  const path = 'D:\\Projects\\slate-desktop'
  const { projectId } = await send('create', {
    type: 'projectName',
    name: 'Slate Desktop',
    icon: 'slate',
    path,
  })
  await send('edit', { type: 'projectName', projectId, name: 'Slate Windows' })
  await send('hide', { type: 'projectVisibility', projectId, hidden: true })
  const results = searchSessions((await service.port.snapshot()).value, '建议保存登录之前')
  const { project, session, excerpt } = results.history[0]
  assert.equal(project.id, projectId)
  assert.equal(project.hidden, true)
  assert.equal(project.name, 'Slate Windows')
  assert.equal(project.path, path)
  assert.equal(project.icon, 'slate')
  assert.equal(session.projectId, projectId)
  assert.equal(session.agentId, 'codex')
  assert.match(excerpt, /建议保存登录之前/)
})

test('整理独立会话，按新列表检索时保留原工作项目和线程', async () => {
  const { createMock, projects } = await import('../dist/mock/index.js')
  const { searchSessions, listProject } = await import('../dist/client/catalog.js')
  const service = createMock({ agentStatus: 'connected' })
  const send = async (commandId, command) => {
    const reply = await service.port.dispatch({ commandId, ...command })
    assert(reply.ok)
    return reply.value
  }
  const origin = projects[0],
    target = projects[1]
  await send('open', { type: 'openProject', path: origin.path })
  await send('second', { type: 'openProject', path: target.path })
  const { sessionId } = await send('create', {
    type: 'createSession',
    projectId: origin.id,
    modelId: 'GPT-5.4',
  })
  const read = async () => (await service.port.snapshot()).value
  const original = (await read()).sessions[0]
  await send('pin', { type: 'organize', ids: [sessionId], action: 'pin' })
  await send('rename', { type: 'sessionTitle', sessionId, title: '登录改进' })
  await send('file', { type: 'listSession', sessionId, listProjectId: target.id })
  const hit = searchSessions(await read(), target.name).current[0]
  assert.equal(listProject(hit.session), target.id)
  assert.equal(hit.project.id, origin.id)
  assert.deepEqual(hit.session, {
    ...original,
    pinned: true,
    title: '登录改进',
    listProjectId: target.id,
  })
})

test('Codex 续聊按原顺序显示多项问答并保留原始记录', () => {
  const rows = [
    { question: '希望使用哪种展示方式？', answer: '列表', questionItemId: 'q1' },
    { question: '需要显示哪些信息？', answer: '名称和更新时间\n含 "待处理" 标识', questionItemId: 'q2' },
  ]
  const Text = '<send_user_message_question_reply>\n' + JSON.stringify(rows) + '\n</send_user_message_question_reply>'
  const item = { ID: 'user-1', Role: 'user', Text }
  const expected = rows.map(({ question, answer }) => ({ question, answer }))
  assert.deepEqual(codexReply('codex', item), expected)
  assert.deepEqual(codexReply('codex', JSON.parse(JSON.stringify(item))), expected)
  assert.equal(item.Text, Text)
})

test('同步会话首次打开去重与单项目 Codex 合并展示', async () => {
  const { projectEntries, showSourceGroups } = await import('../dist/client/subscriptions.js')
  const rows = projectEntries(
    'p1',
    [
      {
        ID: 's1',
        IndexID: 'idx-1',
        ProjectID: 'p1',
        Title: '原会话',
        Archived: false,
        Activity: 200,
        Seq: 2,
        Installation: { Agent: 'codex' },
      },
    ],
    [{ ID: 'idx-1', Session: '', Agent: 'codex', Title: '原会话', Project: 'p1', Updated: 100, Fresh: false }],
  )
  assert.equal(rows.length, 1)
  assert.equal(rows[0].id, 's1')
  assert.equal(rows[0].meta.ID, 'idx-1')

  const singleCodex = [
    { Token: 't1', Agent: 'codex', Label: 'Argus', Kind: 'native', Origin: 'project:a', Count: 0, Selected: false },
    { Token: 't2', Agent: 'codex', Label: '未关联 Codex 项目的会话', Kind: 'unassigned', Origin: 'unassigned', Count: 3, Selected: false },
  ]
  assert.equal(showSourceGroups('codex', singleCodex), false)
  const sharedCodex = [
    ...singleCodex,
    { Token: 't3', Agent: 'codex', Label: 'Argus Docs', Kind: 'native', Origin: 'project:b', Count: 2, Selected: false },
  ]
  assert.equal(showSourceGroups('codex', sharedCodex), true)
})

test('新建会话默认权限继承、单次覆盖与各 Agent 能力判定', async () => {
  const { accessLabel, resolveDraftAccess, supportsYolo, yoloExclusionReason } = await import(
    '../dist/client/access.js'
  )
  const agy = {
    Agent: 'agy',
    AccessModes: ['default', 'accept-edits', 'auto', 'plan', 'yolo'],
    Features: { SessionAccess: true },
  }
  const open = {
    Agent: 'opencode-acp',
    AccessModes: ['default', 'auto'],
    Features: { SessionAccess: true },
  }
  assert.equal(supportsYolo(agy, 'agy'), true)
  assert.equal(supportsYolo(open, 'opencode-acp'), false)
  assert.match(yoloExclusionReason(open, 'opencode-acp'), /自动审批/)
  assert.equal(accessLabel('agy', 'auto'), '自动')
  assert.equal(accessLabel('agy', 'yolo'), '完全访问（YOLO）')
  assert.equal(accessLabel('zcode', 'build'), '变更前确认')

  const inherited = resolveDraftAccess({
    agent: 'agy',
    installation: agy,
    savedDefault: 'yolo',
    override: false,
    overrideMode: '',
  })
  assert.equal(inherited.effective, 'yolo')
  assert.equal(inherited.commandAccess, 'yolo')

  const overridden = resolveDraftAccess({
    agent: 'agy',
    installation: agy,
    savedDefault: 'yolo',
    override: true,
    overrideMode: 'native',
  })
  assert.equal(overridden.effective, '')
  assert.equal(overridden.commandAccess, 'native')
  assert.equal(overridden.overridden, true)
})

test('主题装扮清单同时解析 v2 圣诞雪景与 v1 兼容示例包', async () => {
  const { unzipSync, strFromU8 } = await import('fflate')
  const { parseSceneManifest } = await import('../dist/client/sceneManifest.js')
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

  const loadManifest = (file) => {
    const files = unzipSync(readFileSync(new URL('../public/scenes/' + file, import.meta.url)))
    const raw = JSON.parse(strFromU8(files['manifest.json']))
    return parseSceneManifest(raw, pkg.version, (assetPath) => {
      assert(files[assetPath], 'missing asset ' + assetPath)
      return assetPath
    })
  }

  const christmas = loadManifest('christmas.zip')
  assert.equal(christmas.schemaVersion, 2)
  assert.equal(christmas.id, 'christmas')
  assert.equal(christmas.layers.some((l) => l.anchor === 'top-right'), true)
  assert.equal(christmas.layers.some((l) => l.flipX && l.anchor === 'top-left'), true)
  assert.equal(christmas.layers.some((l) => l.blendMode === 'screen' && l.motion.type === 'pulse'), true)
  assert.equal(christmas.effects.some((e) => e.type === 'flyby' && e.preset === 'santa-sleigh'), true)
  assert.equal(christmas.effects.some((e) => e.type === 'snow' && e.flakeStyle === 'crystalline'), true)
  assert.equal(christmas.effects.some((e) => e.type === 'ground' && e.height > 0), true)

  const minimal = loadManifest('minimal.zip')
  assert.equal(minimal.schemaVersion, 1)
  assert.equal(minimal.id, 'minimal')
  assert.equal(minimal.layers[0].anchor, 'bottom-left')
  assert.equal(minimal.effects.some((e) => e.type === 'snow'), true)
})

test('目录按产品展示，双通道共用历史来源，普通对话扩展独立显示', async () => {
  const { indexDirectory, mockDirectory } = await import('../dist/client/directory.js')
  const extra = {
    ProductID: 'sample-acp', Name: 'Sample', Vendor: 'Sample', IconKey: 'sample-acp',
    Guide: '', SettingsOrder: 10,
    Channels: [{ ChannelID: 'sample-acp', Label: 'Sample', Protocol: 'ACP', Actions: ['chat'], ChatOrder: 10 }],
  }
  const d = indexDirectory({ SchemaVersion: 1, Products: [...mockDirectory.products, extra] })
  assert.equal(d.products.length, 6)
  assert.equal(d.channels.length, 7)
  assert.equal(d.product('opencode-acp'), 'opencode')
  assert.equal(d.history('opencode'), 'opencode-acp')
  const available = ['codex', 'opencode', 'opencode-acp']
  const draft = available.map((id) => d.draftChannel(id, available))
  assert.deepEqual([...new Set(draft)], ['codex', 'opencode-acp'])
  assert.equal(d.draftLabel(draft[1]), 'OpenCode')
  assert.equal(d.labels['opencode-acp'], 'OpenCode ACP')
  assert.equal(d.draftChannel('opencode-acp', ['opencode']), 'opencode')
  assert.equal(d.product('sample-acp'), 'sample-acp')
  assert.equal(d.labels['sample-acp'], 'Sample')
  assert.equal(d.supports('sample-acp', 'chat'), true)
  assert.equal(d.supports('sample-acp', 'worker'), false)
  assert.equal(mockDirectory.products.length, 5)
})

test('预测按 Tab 采纳后发送与手动命中分别统计', async () => {
  const { classifySend } = await import('../dist/client/predictionFeedback.js')
  const suggestion = '提交代码并创建 PR。'
  assert.equal(classifySend(suggestion, suggestion, true), 'sent_original')
  assert.equal(classifySend(suggestion, '提交代码并创建 PR，然后合并。', true), 'sent_edited')
  assert.equal(classifySend(suggestion, suggestion, false), 'manual_exact')
  assert.equal(classifySend(suggestion, '提交代码并创建PR', false), 'manual_normalized')
})
