// Browser-only contract test. WebView2 and the real Wails runtime still need
// the on-device checks in docs/WINDOWS.md.
import assert from 'node:assert/strict'
import { createScene, withBrowser } from '../../frontend/tests/browser.mjs'

const pages = [
  'argus-modes.html#onboard',
  'argus-home.html',
  'argus-history.html',
  'argus-thread.html',
  'argus-bot.html',
  'argus-space.html',
  'argus-focus.html',
  'argus-guardrails.html#sensitive',
]

await withBrowser(async ({ browser, baseURL }) => {
  const { context, page, open, errors } = await createScene({ browser, baseURL })
  try {
    await page.setViewportSize({ width: 1340, height: 836 })
    await page.route('**/*.html*', async (route) => {
      const request = route.request()
      if (request.resourceType() !== 'document' || !request.url().startsWith(baseURL)) {
        return route.fallback()
      }
      const response = await route.fetch()
      const original = await response.text()
      const body = original.replace(
        '<head>',
        `<head><script>
           document.documentElement.dataset.host = 'wails'
           window.calls = []
           window.wails = { Window: {
             Minimise: () => calls.push('min'),
             ToggleMaximise: () => calls.push('max'),
             Close: () => calls.push('close')
           } }
         </script>`,
      )
      return route.fulfill({ response, body })
    })
    for (const path of pages) {
      await open(path)
      if (path === 'argus-thread.html') await page.waitForURL('**/argus-workbench.html')
      const btn = (name) => page.getByRole('button', { name, exact: true })
      const min = btn('最小化')
      await min.waitFor({ state: 'visible', timeout: 5000 })
      const metrics = await min.evaluate((el) => {
        const bar = el.closest('.winBar, header')
        const drag = (node) => getComputedStyle(node).getPropertyValue('--wails-draggable').trim()
        const { left, top, right } = bar.getBoundingClientRect()
        return { drag: drag(bar), control: drag(el), left, top, right }
      })
      assert.equal(metrics.drag, 'drag', path)
      assert.equal(metrics.control, 'no-drag', path)
      assert.ok(
        metrics.left <= 1 && metrics.top <= 1 && metrics.right >= 1339,
        JSON.stringify({ path, metrics }),
      )
      for (const label of ['最小化', '最大化或还原', '关闭窗口']) {
        await btn(label).click({ timeout: 5000 })
      }
      assert.deepEqual(await page.evaluate(() => window.calls), ['min', 'max', 'close'], path)
      console.log('Window controls OK', path)
    }
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
  }
})
