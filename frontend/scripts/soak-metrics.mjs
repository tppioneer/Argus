// Numeric-only sidecar. Keep the Windows sampling path identical with diagnostics disabled.
import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { cpus, release } from 'node:os'
import assert from 'node:assert/strict'

const variant = process.env.ARGUS_SOAK_CASE || 'continuous'
assert(
  [
    'continuous',
    'paired-on',
    'paired-off',
    'fixed-on',
    'fixed-off',
    'growing-on',
    'growing-off',
    'driver',
  ].includes(variant),
)
const directory = resolve('../build/soak', variant)
const rows = []
const cores = cpus().length
const MiB = 1048576
const round = (v) => Math.round(v * 100) / 100
const roles = ['host', 'renderer', 'gpu', 'browser']
function processInfo(pid, ...args) {
  return execFileSync(
    'pwsh',
    [
      '-NoProfile',
      '-NonInteractive',
      '-File',
      resolve('../scripts/windows/soak-process.ps1'),
      '-HostId',
      String(pid),
      ...args,
    ],
    { timeout: 100000, encoding: 'utf8' },
  )
}
export function minimise(pid) {
  processInfo(pid, '-Minimise')
}
// During idle and comparison windows use only Windows counters. Never query
// the page or wake the app to take a sample, even with the debugger attached.
let renderer
function counters(pid) {
  const info = JSON.parse(processInfo(pid))
  assert(
    info.hostCount === 1 && info.rendererCount > 0 && info.rendererIdentity,
    'Windows process counters',
  )
  if (renderer?.pid === pid)
    assert(renderer.identity === info.rendererIdentity, 'WebView2 renderer set changed')
  renderer = { pid, identity: info.rendererIdentity }
  return info
}

export function external(pid, phase, index) {
  mkdirSync(directory, { recursive: true })
  const info = counters(pid)
  const row = { utc: new Date().toISOString(), phase, index, variant }
  for (const k of roles) {
    if (!info[k + 'Count']) continue
    row[k + 'MiB'] = round(info[k + 'Private'] / MiB)
    row[k + 'WorkingMiB'] = round(info[k + 'Working'] / MiB)
  }
  rows.push(row)
  appendFileSync(join(directory, 'samples.jsonl'), JSON.stringify(row) + '\n')
  console.log('External', variant, phase, index, row.rendererMiB, row.rendererWorkingMiB)
}

export function comparisonReport(version, rounds, turns) {
  const result = {
    variant,
    version,
    os: release(),
    cores,
    rounds,
    turns,
    groups: ['before', 'exercise', 'after'].map((phase) =>
      summarize(phase, (r) => r.phase === phase),
    ),
  }
  writeFileSync(join(directory, 'summary.json'), JSON.stringify(result, null, 2))
}

export async function watch(page, { pid, version, home }, iteration) {
  mkdirSync(directory, { recursive: true })
  const log = join(home, '.argus', 'log')
  const meta = {
    iteration,
    version,
    os: release(),
    cores,
    ...(await page.evaluate(() => ({
      width: innerWidth,
      height: innerHeight,
      dpi: devicePixelRatio,
    }))),
  }
  console.log('Runtime', JSON.stringify(meta))
  await page.evaluate(() => {
    const s = (window.soak = { tasks: 0, duration: 0, samples: 0 })
    s.supported = PerformanceObserver.supportedEntryTypes.includes('longtask')
    if (s.supported) {
      s.observer = new PerformanceObserver((entries) => {
        for (const e of entries.getEntries()) {
          s.tasks++
          s.duration += e.duration
        }
      })
      s.observer.observe({ type: 'longtask' })
    }
    // Count the native sampling requests without capturing their payloads.
    const before = window.wails.Events.On('argus:performance', ({ data }) => {
      const event = Array.isArray(data) ? data[0] : data
      if (event?.serial) s.samples++
    })
    s.end = before
  })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  let prev
  return async (mode, phase, extra = {}) => {
    const info = counters(pid)
    const ts = Date.now()
    const metrics = Object.fromEntries(
      (await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]),
    )
    const state = await page.evaluate(() => {
      const s = window.soak
      const root = document.querySelector('.live-reader .live-stream')
      const out = {
        elements: root?.getElementsByTagName('*').length,
        mounted: root?.querySelectorAll('[data-role]').length,
        tasks: s.supported ? s.tasks : null,
        taskMS: s.supported ? Math.round(s.duration) : null,
        probeCount: s.samples,
      }
      s.tasks = 0
      s.duration = 0
      s.samples = 0
      return out
    })
    let native = {}
    if (mode !== 'off') {
      const file = readdirSync(log)
        .filter((x) => /^performance-\d{8}\.jsonl$/.test(x))
        .sort()
        .at(-1)
      if (file) {
        const text = readFileSync(join(log, file), 'utf8')
        const last = text.substring(0, text.lastIndexOf('\n')).trim().split('\n').at(-1)
        if (last) {
          const r = JSON.parse(last)
          native = {
            probeAgeSec: round((ts - Date.parse(r.UTC)) / 1000),
            loaded: r.Page?.LoadedMessages,
            cached: r.Page?.CachedMessages,
            nativeMounted: r.Page?.MountedMessages,
            dedicatedMiB: r.WebViewGPU ? round(r.WebViewGPU.DedicatedBytes / MiB) : null,
            sharedMiB: r.WebViewGPU ? round(r.WebViewGPU.SharedBytes / MiB) : null,
            goMiB: round(r.Go.AllocatedBytes / MiB),
            handles: r.Groups.find((x) => x.Role === 'argus')?.Handles,
          }
        }
      }
    }
    const row = {
      utc: new Date(ts).toISOString(),
      iteration,
      mode,
      phase,
      ...state,
      ...extra,
      ...native,
      heapMiB: round(metrics.JSHeapUsedSize / MiB),
      nodes: metrics.Nodes,
      mainThreadMS: prev ? round((metrics.TaskDuration - prev.metrics.TaskDuration) * 1000) : null,
    }
    for (const k of roles) {
      if (!info[k + 'Count']) continue
      row[k + 'MiB'] = round(info[k + 'Private'] / MiB)
      row[k + 'WorkingMiB'] = round(info[k + 'Working'] / MiB)
      const delta = info[k + 'CPU'] - prev?.info[k + 'CPU']
      if (prev && delta >= 0) row[k + 'CPU'] = round((100 * delta) / (ts - prev.ts) / cores)
    }
    prev = { ts, info, metrics }
    rows.push(row)
    appendFileSync(join(directory, 'samples.jsonl'), JSON.stringify(row) + '\n')
    return row
  }
}

function quantile(list, p) {
  const values = list.filter(Number.isFinite).sort((a, b) => a - b)
  return values.length ? values[Math.ceil(values.length * p) - 1] : null
}
export function summarize(name, filter) {
  const data = rows.filter(filter)
  const out = { name, n: data.length }
  for (const key of [
    'rendererMiB',
    'rendererWorkingMiB',
    'hostMiB',
    'gpuMiB',
    'heapMiB',
    'rendererCPU',
    'hostCPU',
    'tasks',
    'taskMS',
    'inputMS',
    'switchMS',
    'probeCount',
    'cached',
    'mounted',
    'handles',
    'dedicatedMiB',
    'sharedMiB',
    'mainThreadMS',
    'controlMS',
  ]) {
    const list = data.map((r) => r[key])
    out[key] = [0.5, 0.95, 1].map((p) => quantile(list, p))
  }
  console.log('SOAK', JSON.stringify(out))
  return out
}
export function report(duration, turns, version, other) {
  const modes = ['off', 'normal', 'detail']
  const groups = [
    ...other,
    ...['attachedIdle', 'disconnectedIdle'].map((p) => summarize(p, (r) => r.phase === p)),
    summarize('settled', (r) => r.phase === 'settled'),
    ...modes.map((m) => summarize('control-' + m, (r) => r.mode === m && r.phase === 'transition')),
    ...modes.map((m) => summarize(m, (r) => r.mode === m && r.phase === 'active')),
    ...[0, 1, 2, 3].map((i) =>
      summarize('block' + (i + 1), (r) => r.phase === 'active' && r.block === i),
    ),
  ]
  const result = {
    version,
    os: release(),
    cores,
    duration,
    turns,
    distribution: ['p50', 'p95', 'max'],
    groups,
  }
  writeFileSync(join(directory, 'summary.json'), JSON.stringify(result, null, 2))
  if (process.env.GITHUB_STEP_SUMMARY) {
    const keys = [
      'rendererMiB',
      'hostMiB',
      'gpuMiB',
      'heapMiB',
      'rendererCPU',
      'inputMS',
      'switchMS',
      'taskMS',
    ]
    const table = groups.map((g) => [
      g.name,
      g.n,
      ...keys.map((k) => g[k].map((x) => x ?? '—').join(' / ')),
    ])
    const lines = [['phase', 'N', ...keys], Array(keys.length + 2).fill('---'), ...table]
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      '## Windows WebView2 ' +
        version +
        '\n\n' +
        duration +
        ' seconds · ' +
        turns +
        ' live turns · median / P95 / maximum\n\n' +
        lines.map((r) => '| ' + r.join(' | ') + ' |').join('\n') +
        '\n',
    )
  }
  assert.equal(rows.filter((r) => r.phase === 'attachedIdle').length, 20)
  assert.equal(rows.filter((r) => r.phase === 'disconnectedIdle').length, 10)
  assert(duration >= 7200 && turns === 68 && other.length === 3 && other.every((g) => g.n === 10))
  assert(rows.filter((r) => r.phase === 'active').length === 240)
  for (const m of modes) {
    const observed = rows.filter((r) => r.mode === m && r.phase === 'active')
    assert.equal(observed.length, 80)
    assert(
      m === 'off'
        ? observed.slice(1).every((r) => !r.probeCount)
        : observed.some((r) => r.probeCount > 0),
    )
  }
}
