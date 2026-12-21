// The mock bridge affects only chrome. Compare the full client at each scale.
import { withBrowser } from '../tests/browser.mjs'
import { assertStandardBuild } from '../tests/standard.mjs'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import pixelmatch from 'pixelmatch'
import assert from 'node:assert/strict'
assertStandardBuild()
const result = new URL('../test-results/client/', import.meta.url)
const refs = new URL('../../design/client/', import.meta.url)
mkdirSync(result, { recursive: true })
const capture = process.argv.includes('--capture')
const index = capture ? [] : JSON.parse(readFileSync(new URL('manifest.json', refs)))
const rows = []
const cases = [
  ['07A', 'argus-history.html#project', ['.segments', '.search', '.row', '.row[data-id="7"]']],
  [
    '30',
    'argus-modes.html#team',
    [
      '.team-workspace .topbar',
      '.team-workspace .composer',
      '.team-inspect',
      '.team-workspace .team-publish',
    ],
  ],
]
const sizes = [
  [1000, 600, 1],
  [1280, 720, 1],
  [1340, 836, 1],
  [1340, 836, 1.25],
  [1340, 836, 1.5],
]
await withBrowser(async ({ browser, baseURL }) => {
  for (const [width, height, dpr] of sizes) {
    const origin = new URL(baseURL).origin
    for (const [id, address, selectors] of cases) {
      const context = await browser.newContext({
        baseURL,
        viewport: { width, height },
        deviceScaleFactor: dpr,
        locale: 'zh-CN',
        colorScheme: 'light',
        serviceWorkers: 'block',
      })
      try {
        const page = await context.newPage()
        const errors = []
        page.on('pageerror', (e) => errors.push(e.message))
        await page.route('**/*', async (route) => {
          const request = route.request()
          if (new URL(request.url()).origin !== origin) {
            errors.push(request.url())
            return route.abort()
          }
          if (request.resourceType() !== 'document') return route.continue()
          const response = await route.fetch()
          const body = (await response.text()).replace(
            '<head>',
            "<head><script>document.documentElement.dataset.host='wails';window.wails={Window:{}}</script>",
          )
          return route.fulfill({ response, body })
        })
        await page.goto(address)
        await page.locator(selectors[0]).first().waitFor()
        await page.evaluate(() => document.fonts.ready)
        await page.mouse.move(2, 2)
        await page.waitForTimeout(200)
        const file = id + '-' + width + 'x' + height + '-' + dpr * 100 + '.png'
        const boxes = await page.evaluate(
          (selectors) =>
            selectors.map((selector) => {
              const { x, y, width, height } = document
                .querySelector(selector)
                .getBoundingClientRect()
              return { selector, box: [x, y, width, height].map((n) => Math.round(n * 100) / 100) }
            }),
          selectors,
        )
        for (const {
          selector,
          box: [x, y, w, h],
        } of boxes) {
          assert(
            x >= 0 && y >= 0 && x + w <= width + 0.1 && y + h <= height + 0.1 && w > 0 && h > 0,
            file + ' ' + selector,
          )
        }
        const png = await page.screenshot({ caret: 'hide', scale: 'device' })
        writeFileSync(new URL(file, result), png)
        const sha256 = createHash('sha256').update(png).digest('hex')
        const live = PNG.sync.read(png)
        const row = {
          id,
          address,
          file,
          width,
          height,
          dpr,
          pixels: [live.width, live.height],
          boxes,
          sha256,
        }
        if (!capture) {
          const ref = index.find((r) => r.file === file)
          const original = readFileSync(new URL(ref.file, refs))
          assert.equal(createHash('sha256').update(original).digest('hex'), ref.sha256)
          assert.deepEqual(row.pixels, ref.pixels)
          assert.deepEqual(ref.boxes, boxes)
          const img = PNG.sync.read(original)
          const count = pixelmatch(img.data, live.data, null, img.width, img.height, {
            threshold: 0.1,
            includeAA: false,
          })
          assert(count <= img.width * img.height * 0.005, file + ' difference ' + count)
          console.log('PASS', file, count)
        } else console.log('Candidate', file)
        assert.deepEqual(errors, [])
        rows.push(row)
      } finally {
        await context.close()
      }
    }
  }
})
assert.equal(rows.length, 10)
if (!capture) assert.equal(rows.length, index.length)
writeFileSync(new URL('manifest.json', result), JSON.stringify(rows, null, 2) + '\n')
