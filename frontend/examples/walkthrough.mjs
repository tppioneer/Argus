// No shell or provider calls. All user choices in this scripted fixture are explicit.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createMock, projects } from '../dist/mock/index.js'

const flags = new Set(process.argv.slice(2))
const harness = createMock()
const log = []
const { port } = harness
const read = async () => {
  const result = await port.snapshot()
  assert(result.ok)
  return result.value
}
const events = []
const detach = port.subscribe((event) => events.push(event))
const step = async (command) => {
  const result = await port.dispatch(command)
  assert(result.ok, JSON.stringify(result))
  log.push({ command, result })
  return result.value
}
const question = 'GitHub 登录时，邮箱与已有账号相同怎么办？'
await step({ type: 'connect', commandId: 'c1' })
const { projectId } = await step({ type: 'openProject', commandId: 'c2', path: projects[0].path })
const { sessionId } = await step({
  type: 'createSession',
  commandId: 'c3',
  projectId,
  modelId: (await read()).codex.models[0],
})
const { turnId } = await step({
  type: 'send',
  commandId: 'c4',
  sessionId,
  text: question,
  previousTurnId: null,
})
const advance = async (kind) => {
  for (let i = 0; i < 10; i++) {
    harness.tick(sessionId)
    const s = (await read()).sessions[0]
    if (s.status === 'running') continue
    assert.equal(s.pending?.kind, kind)
    log.push({ pending: s.pending })
    return s.pending
  }
  throw Error('未到达 ' + kind)
}
const ref = ({ sessionId, turnId, requestId, revision }) => ({
  sessionId,
  turnId,
  requestId,
  revision,
})
const ask = await advance('question')
await step({ commandId: 'c5', type: 'answer', ...ref(ask), optionId: 'verify' })
const proposal = await advance('proposal')
const { reportId, reportVersion, baseRevision } = proposal
const { path } = await step({ commandId: 'c6', type: 'copyReportPath', sessionId, reportId })
assert.equal((await read()).sessions[0].changes.length, 0)
const repair = await step({
  commandId: 'c7',
  type: 'decideProposal',
  ...ref(proposal),
  reportId,
  reportVersion,
  baseRevision,
  decision: 'approve',
})
assert.notEqual(repair.turnId, turnId)
const permission = await advance('command')
await step({ commandId: 'c8', type: 'decideCommand', ...ref(permission), decision: 'allowOnce' })
const snapshot = await read()
detach()
const s = snapshot.sessions[0]
assert.equal(snapshot.mode, 'mock')
assert.equal(s.threadId, s.reports[0].threadId)
assert.equal(s.verification.status, 'passed')
assert.equal(s.status, 'completed')
assert.equal(s.pending, null)
assert.deepEqual(
  events.map((e) => e.seq),
  Array.from({ length: snapshot.seq }, (_, i) => i + 1),
)
const { serial, clocks, commands } = JSON.parse(harness.dump())
const trace = { log, events, snapshot, memory: { serial, clocks, commands } }
if (flags.has('--json')) console.log(JSON.stringify(trace, null, 2))
else if (flags.has('--check')) {
  assert.deepEqual(
    trace,
    JSON.parse(readFileSync(new URL('walkthrough.json', import.meta.url), 'utf8')),
  )
  console.log('契约回放一致 · ' + events.length + ' 个连续事件，原线程 ' + s.threadId)
} else {
  console.log(
    [
      'Argus · Mock 模拟数据 · 未读写项目，未执行命令',
      '1  ' + snapshot.projects[0].name + ' / Codex / ' + s.modelId + ' / ' + s.threadId,
      '2  用户提问　' + question,
      '3  单选确认　' + ask.options[0].label,
      '4  只读报告　' + path + ' （模拟路径）',
      '5  批准 v' + reportVersion + ' · 同线程 ' + turnId + ' → ' + repair.turnId,
      '6  单独允许本次验证　' + permission.command,
      '7  ' + s.changes.length + ' 个模拟文件变更 · ' + s.verification.output,
    ].join('\n'),
  )
}
