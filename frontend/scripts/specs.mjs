import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const design = new URL('../../design/', import.meta.url)
const archive = JSON.parse(readFileSync(new URL('reference-archive.json', design)))
const demo = new URL('../test-results/candidates/', import.meta.url)
const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version
const entry = {
  history: 'history/history.tsx',
  modes: 'modes/multi.tsx',
  thread: 'thread/main.tsx',
  focus: 'focus/main.tsx',
  bot: 'bot/Relay.tsx',
  space: 'bot/Space.tsx',
  guardrails: 'guardrails/preview.tsx',
  home: 'modes/Home.tsx',
}
// A route is only the starting point. Link the files that render the captured
// state as well, especially for dialogs shared by several application modules.
const related = [
  [/^0[123]/, 'modes/DirectSetup.tsx modes/direct.css modes/firstRun.css'],
  [
    /^(04|05|12|13|18|P02)$/,
    'settings/AgentSettings.tsx settings/agents.css settings/agentProfile.ts',
  ],
  [/^06$/, 'modes/firstRun.css'],
  [/^(07|08|10|11)$/, 'thread/Manager.tsx thread/manager.css thread/style.css thread/search.ts'],
  [
    /^07[A-G]$/,
    'history/SessionList.tsx history/ProjectTree.tsx history/Preview.tsx history/history.css history/useHistory.ts history/threads.ts',
  ],
  [
    /^(09|1[4-7]|29|31)/,
    'modes/DirectSetup.tsx modes/direct.css modes/SessionModes.tsx modes/sessionModes.css modes/sessionPool.ts',
  ],
  [/^(09|14)/, 'modes/ModelPicker.tsx modes/modelPicker.css'],
  [/^1[89]$/, 'modes/ModelPool.tsx modes/poolPreview.css modes/poolScheduler.ts'],
  [/^(2[0-6]|C|H)/, 'thread/Chat.tsx thread/thread.css thread/store.ts'],
  [/^2[123]/, 'thread/ThreadInbox.tsx thread/threadInbox.css'],
  [/^(25|26|C20|H01[EH])/, 'thread/Changes.tsx thread/changes.css'],
  [
    /^(27|28|P)/,
    'settings/center.tsx settings/panes.tsx settings/center.css settings/sections.css settings/preferences.ts',
  ],
  [/^30/, 'modes/team.css ../styles/multi.css'],
  [/^3[2-4]/, 'modes/Parallel.tsx modes/parallel.css'],
  [
    /^(3[5-9]|4[0-3])/,
    'bot/BotFlow.tsx bot/botFlow.css bot/BotExamples.tsx bot/botExamples.css bot/RelayFrame.tsx',
  ],
  [
    /^(4[4-9]|5|60|61)/,
    'bot/Reports.tsx bot/TaskSession.tsx bot/BotSummary.tsx bot/relay.css bot/relayLogic.ts bot/workerPool.ts',
  ],
  [/^(38|53[AB])$/, 'bot/BotFlow.tsx bot/botFlow.css bot/botPreferences.ts bot/botCapacity.ts'],
  [/^B\d/, 'bot/SixIssues.tsx bot/SixLive.tsx bot/sixPlan.ts bot/sixIssues.css bot/TaskSession.tsx bot/RelayFrame.tsx'],
  [/^(62|F)/, 'focus/Overview.tsx focus/Review.tsx focus/Decisions.tsx focus/flow.css'],
  [/^6[3-9]/, 'bot/Reclaim.tsx bot/reclaim.css bot/space.css bot/reclaimRules.ts'],
  [
    /^S/,
    'guardrails/Picker.tsx guardrails/Rules.tsx guardrails/Batch.tsx guardrails/guardrails.css',
  ],
  [/^C/, 'thread/rich/MessageBody.tsx thread/rich/replies.css'],
  [/^C(0[4-9]|1[56])/, 'thread/rich/Artifacts.tsx thread/rich/Figures.tsx'],
  [/^C1[1-4]/, 'thread/rich/LocalLinks.tsx thread/rich/localLinks.css'],
  [
    /^C(1[7-9]|20)/,
    'thread/rich/SourcePane.tsx thread/rich/sourcePane.css thread/rich/sourceSyntax.ts',
  ],
  [/^H/, 'thread/handoff/RadialMenu.tsx thread/handoff/wheel.css thread/handoff/actions.css'],
  [/^H01/, 'thread/handoff/Actions.tsx thread/handoff/Progress.tsx thread/handoff/state.ts'],
  [
    /^(26|30[AB]|H02)/,
    'thread/handoff/PublishDialog.tsx thread/handoff/PublishMessage.tsx thread/handoff/publish.css thread/handoff/publish.ts',
  ],
]
function filesFor(id) {
  const names = related.filter(([match]) => match.test(id)).flatMap(([, names]) => names.split(' '))
  assert(names.length > 0, id + ' 缺少组件或样式路径')
  return [...new Set(names)].map(
    (path) => '../../frontend/src/' + (path.startsWith('../') ? path.slice(3) : 'features/' + path),
  )
}

export function reviewSpec(row, hash) {
  const id = row.no
  const file = new URL('specs/' + id + '.json', design)
  const staticOnly = Object.hasOwn(archive, id)
  const module = row.route.match(/argus-(\w+)\.html/)[1]
  const screen = {
    version,
    id,
    title: row.title,
    section: row.group,
    baseline: '../screenshots/' + row.file,
    sha256: hash,
    viewport: {
      unit: 'CSS px',
      width: 1416,
      height: 900,
      deviceScaleFactor: 2,
      client: [38, 32, 1340, 836],
    },
    route: row.route,
    action: row.step,
    expected: row.note,
    source: '../../frontend/src/features/' + entry[module],
    related: filesFor(id),
    tokens: '../tokens.json',
    method: staticOnly ? 'static-png' : 'computed-layout',
  }
  for (const path of [screen.source, screen.tokens, ...screen.related])
    assert(existsSync(new URL(path, file)), path)
  const selected = process.argv
    .find((arg) => arg.startsWith('--spec-ids='))
    ?.split('=')[1]
    .split(',')
  if (process.argv.includes('--record-specs') && (!selected || selected.includes(id))) {
    const data = staticOnly
      ? { elements: archive[id], theme: 'light' }
      : JSON.parse(readFileSync(new URL(id + '.json', demo)))
    if (!staticOnly) assert(data.id === id && hash === data.sha256, id + ' 标注与原图不一致')
    const styles = []
    const elements = data.elements.map(({ css, ...element }) => {
      if (!css) return element
      let index = styles.findIndex((s) => JSON.stringify(s) === JSON.stringify(css))
      if (index < 0) index = styles.push(css) - 1
      return { ...element, style: index }
    })
    const doc = {
      ...screen,
      theme: data.theme,
      scene: staticOnly ? null : '../../frontend/tests/visual/scenes/' + data.scene,
      elements,
      styles,
    }
    mkdirSync(new URL('specs/', design), { recursive: true })
    writeFileSync(file, JSON.stringify(doc, null, 2) + '\n')
  }
  const data = JSON.parse(readFileSync(file))
  for (const [key, value] of Object.entries(screen))
    assert.deepEqual(data[key], value, id + ' ' + key)
  if (staticOnly) assert.deepEqual(data.elements, archive[id])
  else assert(data.scene && existsSync(new URL(data.scene, file)), id)
  assert(data.elements.length > 0, id)
  for (const el of data.elements) {
    const [x, y, w, h] = el.box
    assert(
      el.label &&
        el.box.length === 4 &&
        el.box.every(Number.isFinite) &&
        w > 0 &&
        h > 0 &&
        x >= -0.1 &&
        y >= -0.1 &&
        x + w <= 1416.1 &&
        y + h <= 900.1,
      id + ' ' + JSON.stringify(el),
    )
    if (!staticOnly) assert(data.styles[el.style]?.font, id)
  }
  const seen = new Set()
  const marks = []
  for (const el of data.elements) {
    if (seen.has(el.label)) continue
    seen.add(el.label)
    marks.push([el.label, el.box])
    if (marks.length === 28) break
  }
  return { marks, staticOnly }
}
