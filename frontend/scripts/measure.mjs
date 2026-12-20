// Create a review candidate next to the test results. This never rewrites a reference.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { withBrowser, createScene } from '../tests/browser.mjs'
import { assertStandardBuild } from '../tests/standard.mjs'
import { inspectLayout } from './measure-layout.mjs'
assertStandardBuild()
const out = new URL('../test-results/candidates/', import.meta.url)
mkdirSync(out, { recursive: true })
const directory = new URL('../tests/visual/scenes/', import.meta.url)
const filter = process.argv.slice(2)
const scenes = readdirSync(directory)
  .filter(
    (s) =>
      s.endsWith('.mjs') &&
      !['11-guardrails.mjs', '12-policy-view.mjs'].includes(s) &&
      (!filter.length || filter.includes(s.slice(0, 2))),
  )
  .sort()
assert(scenes.length, '没有匹配的标准版场景')
async function worker(runtime) {
  while (scenes.length) {
    const name = scenes.shift()
    const { default: run, ids } = await import(new URL(name, directory))
    assert(!ids.some((id) => id.startsWith('S') || id === 'P08'))
    const { page, context, errors, open } = await createScene(runtime)
    const seen = []
    try {
      const shot = async (id, { hover = false } = {}) => {
        assert(ids.includes(id) && !seen.includes(id))
        if (!hover) await page.mouse.move(2, 2)
        for (const frame of page.frames()) await frame.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(190)
        const image = await page.screenshot({ caret: 'hide', scale: 'device' })
        const data = await page.evaluate(inspectLayout)
        assert(data.elements.length >= 3, id)
        const sha256 = createHash('sha256').update(image).digest('hex')
        writeFileSync(new URL(id + '.png', out), image)
        writeFileSync(
          new URL(id + '.json', out),
          JSON.stringify({ id, sha256, scene: name, ...data }),
        )
        seen.push(id)
        console.log(name, id, data.elements.length)
      }
      await run({ page, open, shot })
      assert.deepEqual(seen.sort(), [...ids].sort())
      assert.deepEqual(errors, [])
    } catch (e) {
      console.error('FAILED', name, e.stack, errors)
      await page
        .screenshot({ path: fileURLToPath(new URL('error-' + name + '.png', out)) })
        .catch(() => {})
      process.exitCode = 1
    } finally {
      await context.close()
    }
  }
}
await withBrowser((runtime) => Promise.all([worker(runtime), worker(runtime)]))
