import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { PNG } from 'pngjs'
import pixelmatch from 'pixelmatch'
import assert from 'node:assert/strict'
import { assertStandardBuild } from '../standard.mjs'
import { withBrowser, createScene } from '../browser.mjs'

const options = parseArgs({
  options: { id: { type: 'string' }, smoke: { type: 'boolean' }, save: { type: 'boolean' } },
}).values
const base = new URL('../../../design/', import.meta.url)
const { pages } = JSON.parse(readFileSync(new URL('screens.json', base), 'utf8'))
const scenes = await Promise.all(
  readdirSync(new URL('./scenes/', import.meta.url))
    .filter((n) => n.endsWith('.mjs'))
    .sort()
    .map(async (name) => ({ name, ...(await import('./scenes/' + name)) })),
)
const ids = pages.map((p) => p.no)
assert.equal(new Set(ids).size, 159)
assert.deepEqual(scenes.flatMap((s) => s.ids).sort(), [...ids].sort(), '场景与设计清单不一致')
// Preserve the accepted enterprise screenshots as static design references.
const archived = new Set(['S01', 'S02', 'S03', 'S04', 'S05', 'P08'])
const picked = options.id
  ? options.id.toUpperCase().split(',')
  : options.smoke
    ? [
        '01',
        '06',
        '07A',
        '20',
        '28',
        '09',
        '35',
        '44',
        '57',
        'F01',
        '63',
        'P04',
        'C01',
        'C13',
        'C17',
        'H01C',
        'H02G',
      ]
    : ids.filter((id) => !archived.has(id))
for (const id of picked) {
  assert(ids.includes(id), '未知编号 ' + id)
  assert(!archived.has(id), id + ' 是存档参考图，不在标准版运行。请查看 design/screenshots。')
}
assertStandardBuild()
const dest = new URL('../../test-results/visual/', import.meta.url)
mkdirSync(dest, { recursive: true })
const report = {
  browser: '',
  platform: process.platform,
  viewport: [1416, 900],
  dpr: 2,
  profile: 'standard',
  referenceOnly: [...archived],
  threshold: 0.1,
  maxRatio: 0.005,
  includeAA: false,
  results: [],
  errors: [],
}
const files = new Map(pages.map((p) => [p.no, p.file]))
const queue = scenes.filter((s) => s.ids.some((id) => picked.includes(id)))
function compare(id, buffer) {
  const expected = PNG.sync.read(readFileSync(new URL('screenshots/' + files.get(id), base)))
  const actual = PNG.sync.read(buffer)
  const { width, height } = expected
  assert.deepEqual([actual.width, actual.height], [width, height])
  const diff = new PNG({ width, height })
  const count = pixelmatch(expected.data, actual.data, diff.data, width, height, {
    threshold: report.threshold,
    includeAA: report.includeAA,
  })
  const ratio = count / (width * height)
  const pass = ratio <= report.maxRatio
  const saved = !pass || options.save === true
  if (saved) {
    writeFileSync(new URL(id + '.png', dest), buffer)
    writeFileSync(new URL(id + '-diff.png', dest), PNG.sync.write(diff))
  }
  report.results.push({ id, count, ratio, pass, saved })
  console.log(pass ? 'PASS' : 'FAIL', id, (100 * ratio).toFixed(4) + '%', count)
}
async function worker(runtime) {
  while (queue.length) {
    const scene = queue.shift()
    const { page, context, open, errors } = await createScene(runtime)
    try {
      const seen = new Set()
      const shot = async (id, { hover = false } = {}) => {
        assert(scene.ids.includes(id) && !seen.has(id), '重复或未登记的画面 ' + id)
        seen.add(id)
        if (!picked.includes(id)) return
        // C13 records the visible application name and path under the pointer.
        if (!hover) await page.mouse.move(2, 2)
        for (const frame of page.frames())
          await frame.evaluate(async () => {
            await document.fonts.ready
          })
        await sleep(190)
        const image = await page.screenshot({ caret: 'hide', scale: 'device' })
        compare(id, image)
      }
      await scene.default({ page, open, shot })
      assert.deepEqual([...seen].sort(), [...scene.ids].sort())
    } catch (e) {
      errors.push(e.stack || e.message)
      await page
        .screenshot({ path: fileURLToPath(new URL(scene.name + '.png', dest)), timeout: 4000 })
        .catch(() => {})
    } finally {
      await context.close()
      if (errors.length) {
        report.errors.push({ scene: scene.name, errors })
        console.error(scene.name, errors.join('\n').slice(0, 1100))
      }
    }
  }
}
await withBrowser(async (runtime) => {
  report.browser = runtime.browser.version()
  await Promise.all([worker(runtime), worker(runtime)])
})
report.results.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
const passed = report.results.filter((r) => r.pass).length
const title = 'Argus · ' + passed + ' / ' + picked.length + ' 通过'
const escape = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
writeFileSync(new URL('report.json', dest), JSON.stringify(report, null, 2))
writeFileSync(
  new URL('index.html', dest),
  `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>${title}</title><style>body{font:15px/1.6 system-ui;margin:40px auto;max-width:900px;color:#1b2432}td,th{padding:8px 15px;text-align:left;border-bottom:1px solid #ddd}a{color:#06c}pre{white-space:pre-wrap}.fail{color:#b42318}</style><h1>${title}</h1>
<p>Chromium ${report.browser} · ${report.platform} · 1416 × 900 @2x · 单页差异率 ≤ 0.5%</p>
<p>标准版 · 安全护栏始终关闭。S01–S05、P08 沿用存档图，不计入本次实测。</p>
<pre>${report.errors.map((e) => escape(e.scene + ' ' + e.errors.join('\n'))).join('\n')}</pre>
<table><tr><th>编号</th><th>原型</th><th>差异像素</th><th>差异率</th><th>构建画面</th></tr>
${report.results.map(({ id, count, ratio, pass, saved }) => `<tr class="${pass ? '' : 'fail'}"><td>${id}</td><td><a href="../../../design/screenshots/${files.get(id)}">${escape(pages.find((p) => p.no === id).title)}</a></td><td>${count}</td><td>${(100 * ratio).toFixed(4)}%</td><td>${saved ? `<a href="${id}.png">实测</a> · <a href="${id}-diff.png">差异</a>` : '通过'}</td></tr>`).join('')}</table></html>`,
)
console.log(title, '·', fileURLToPath(dest))
if (report.errors.length || passed !== picked.length) process.exitCode = 1
