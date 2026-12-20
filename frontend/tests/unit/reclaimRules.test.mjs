import test from 'node:test'
import assert from 'node:assert/strict'
import { applyCleanup, keepReason } from '../../src/features/bot/reclaimRules.ts'

const entry = (id, patch = {}) => ({
  id,
  status: 'done',
  primary: false,
  locked: false,
  owner: 'argus',
  path: 'D:\\Argus\\worktrees\\orbit-web\\' + id,
  branch: 'feature/' + id,
  verified: true,
  changes: 0,
  untracked: 0,
  ignored: 0,
  merged: true,
  cleaned: false,
  archived: false,
  sizeMB: 24,
  ...patch,
})

test('completed, verified, clean and merged worktrees qualify regardless of archive state', () => {
  const rows = [entry('a'), entry('b', { archived: true })]
  for (const row of rows) assert.equal(keepReason(row, rows), null)
})

test('protected worktrees are never cleaned, including archived ones', () => {
  const cases = {
    cleaned: { cleaned: true },
    primary: { primary: true },
    running: { status: 'running' },
    pending: { status: 'queued' },
    external: { owner: 'external' },
    unknown: { verified: false },
    locked: { locked: true },
    changes: { changes: 3 },
    untracked: { untracked: 1 },
    ignored: { ignored: 1 },
    unmerged: { merged: false },
  }
  const rows = Object.entries(cases).map(([id, props]) => entry(id, { archived: true, ...props }))
  const ids = rows.map((row) => row.id)
  for (const row of rows) assert.equal(keepReason(row, rows), row.id)
  assert.deepEqual(applyCleanup(rows, ids), { rows, freedMB: 0, cleanedIds: [], skippedIds: ids })
})

test('unknown counts, sizes and incomplete metadata fail closed', () => {
  for (const patch of [
    { path: '' },
    { branch: null },
    { owner: undefined },
    { primary: undefined },
    { changes: NaN },
    { changes: '0' },
    { ignored: -1 },
    { untracked: null },
    { ignored: undefined },
    { sizeMB: Infinity },
    { sizeMB: -1 },
    { merged: undefined },
  ]) {
    const row = entry('a', patch)
    assert.equal(keepReason(row, [row]), 'unknown')
  }
})

test('sharing remains protected across archive boundaries and bulk selection', () => {
  const a = entry('a')
  const b = entry('b', { archived: true, path: a.path + '/' })
  assert.equal(keepReason(a, [a, b]), 'shared')
  assert.deepEqual(applyCleanup([a, b], ['a', 'b']).skippedIds, ['a', 'b'])
  assert.equal(keepReason(a, [a, { ...b, cleaned: true }]), null)
})

test('rechecks a stale selection against current state, including missing IDs', () => {
  const initial = ['a', 'b', 'c', 'd'].map((id) => entry(id))
  const ids = initial.filter((row) => !keepReason(row, initial)).map((row) => row.id)
  const latest = [entry('a', { status: 'running' }), entry('b', { changes: 1 }), entry('d')]
  const result = applyCleanup(latest, ids)
  assert.deepEqual(result.skippedIds, ['a', 'b', 'c'])
  assert.deepEqual(result.cleanedIds, ['d'])
  assert.equal(result.freedMB, 24)
})

test('keeps branch and metadata, skips unselected sessions, immutable and idempotent', () => {
  const rows = Object.freeze([entry('a'), entry('b'), entry('c', { sizeMB: 7 })].map(Object.freeze))
  const result = applyCleanup(rows, ['a', 'a', 'c'])
  assert.equal(result.freedMB, 31)
  assert.deepEqual(result.cleanedIds, ['a', 'c'])
  assert.deepEqual(result.rows, [
    { ...rows[0], cleaned: true, archived: true },
    rows[1],
    { ...rows[2], cleaned: true, archived: true },
  ])
  assert.deepEqual(applyCleanup(result.rows, ['a', 'c']), {
    rows: result.rows,
    cleanedIds: [],
    skippedIds: ['a', 'c'],
    freedMB: 0,
  })
})

test('ambiguous IDs cannot apply a safe decision to a protected session', () => {
  const rows = [entry('a', { primary: true }), entry('a')]
  assert.deepEqual(applyCleanup(rows, ['a']), {
    rows,
    freedMB: 0,
    cleanedIds: [],
    skippedIds: ['a'],
  })
})

test('Windows mixed separators and case cannot bypass shared-worktree protection', () => {
  const row = entry('S-1042')
  const other = entry('S-1050', { path: 'd:/ARGUS/worktrees/orbit-web/s-1042/' })
  const ambiguous = entry('S-1060', {
    path: 'D:\\Argus\\worktrees\\orbit-web\\..\\orbit-web\\S-1042',
  })
  assert.equal(keepReason(row, [row, other]), 'shared')
  assert.equal(keepReason(ambiguous, [ambiguous]), 'unknown')
})
