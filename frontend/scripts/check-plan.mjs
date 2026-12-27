import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'

const docs = new URL('../../docs/', import.meta.url)
const read = (file) => readFileSync(new URL(file, docs), 'utf8')
const requirements = read('01-requirements.md')
const plan = read('02-roadmap.md')
const views = read('screen-map.md')
const frozen = 'e0920684942f504e5e29bccc3cc4fdf3096c7335'
const tag = 'design-v0.0.1'
const ids = (prefix, count) =>
  Array.from({ length: count }, (_, i) => prefix + String(i + 1).padStart(2, '0'))
const features = ids('R', 12)
assert.deepEqual(
  [...requirements.matchAll(/^## (R\d+) /gm)].map((m) => m[1]),
  features,
)
const checks = [...requirements.matchAll(/^- \[[ x]\] \*\*(R\d+-[A-Z])/gm)].map((m) => m[1])
assert.equal(checks.length, 31)
assert.equal(new Set(checks).size, checks.length)
const evidence = [...read('15-acceptance.md').matchAll(/^\| (R\d+-[A-Z]) \|/gm)].map((m) => m[1])
assert.deepEqual(evidence, checks, '每条验收需一份独立记录')
for (const id of features)
  assert(
    checks.some((c) => c.startsWith(id + '-')),
    id,
  )
const tickets = plan
  .split('\n')
  .filter((s) => /^\| T\d+ /.test(s))
  .map((s) => s.split('|').map((x) => x.trim()))
assert.deepEqual(
  tickets.map((t) => t[1].split(' ')[0]),
  ids('T', 22),
)
for (const [i, t] of tickets.entries()) {
  assert.equal(t[4], i === 0 ? 'I0' : tickets[i - 1][1].split(' ')[0])
  assert.equal(t[3], 'mock.' + (i < 6 ? 1 : i < 11 ? 2 : i < 18 ? 3 : 4))
  assert(t[2].match(/R\d+/g)?.every((id) => features.includes(id)))
}
const rows = views
  .split('\n')
  .filter((l) => l.includes('/design/specs/'))
  .map((l) => l.split('|').map((x) => x.trim()))
assert.equal(rows.length, 159)
assert.equal(new Set(rows.map((row) => row[1])).size, 159)
const first = rows.filter((row) => row[3] === 'V0.1.0-mock')
assert.equal(first.length, 39)
for (const row of rows)
  assert(row[2].includes('/blob/' + tag + '/design/specs/' + row[1] + '.json)'))
for (const file of [
  '../README.md',
  '../AGENTS.md',
  ...readdirSync(docs).filter((n) => n.endsWith('.md')),
]) {
  const raw = read(file).replace(/`[^`]*`/g, '')
  for (const [, href] of raw.matchAll(/\]\(([^)]+)\)/g)) {
    if (!href.startsWith('https://'))
      assert(existsSync(new URL(href.split('#')[0], new URL(file, docs))), file + ' ' + href)
  }
}
const example = JSON.parse(read('../frontend/examples/walkthrough.json'))
const snippets = [...read('05-contract.md').matchAll(/```json\s*([^\x60]+)```/g)].map((m) =>
  JSON.parse(m[1]),
)
const approval = example.log.find((entry) => entry.command?.commandId === 'c7')
const approvalIndex = snippets.findIndex((value) => value.commandId === 'c7')
assert.deepEqual(snippets[approvalIndex], approval.command)
assert.deepEqual(snippets[approvalIndex + 1], approval.result)
const dispatchIndex = snippets.findIndex((value) => value.intentRef === 'msg-81')
const request = snippets[dispatchIndex]
const receipt = snippets[dispatchIndex + 1]
assert.equal(receipt.batchId, request.batchId)
assert.equal(receipt.planVersion, request.planVersion)
assert.equal(receipt.revision, request.expectedRevision + 1)
assert.deepEqual(receipt.items.map((task) => task.taskId), request.selectedTaskIds)
console.log('计划校验通过 · 12 项需求 · 31 条验收 · 22 张工单 · 159 个原型归属')
if (process.argv.includes('--baseline')) {
  const git = (...args) =>
    execFileSync('git', args, { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 })
  assert.equal(git('rev-parse', 'refs/tags/' + tag + '^{commit}').trim(), frozen)
  const index = JSON.parse(git('show', frozen + ':design/screens.json'))
  assert.deepEqual(
    rows.map((r) => r[1]),
    index.pages.map((p) => p.no),
  )
  for (const [, id, title] of first) {
    const ref = JSON.parse(git('show', frozen + ':design/specs/' + id + '.json'))
    assert.equal(ref.id, id)
    assert.equal(ref.method, 'computed-layout')
    assert(title.startsWith('[' + ref.title + ']'), id)
  }
  console.log('静态核对通过 · ' + tag + ' · 39 份首版参考')
}
