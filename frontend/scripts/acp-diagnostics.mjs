// Windows CI only. Connect to the throwaway argus_capture build, never to a user's browser.
import { chromium } from 'playwright'
import { createServer } from 'node:net'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdtempSync } from 'node:fs'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'

const root = resolve('build/acp-check')
const home = mkdtempSync(join(process.env.RUNNER_TEMP, 'acp-diag-'))
const socket = createServer().listen(0, '127.0.0.1')
await once(socket, 'listening')
const port = socket.address().port
await new Promise((done) => socket.close(done))
const app = spawn(join(root, 'diagnostic-check.exe'), [], {
  stdio: 'inherit',
  env: {
    ...process.env,
    USERPROFILE: home,
    ARGUS_CAPTURE_PORT: String(port),
    ARGUS_DIAGNOSTIC_FIXTURE: '1',
  },
})
let browser
try {
  const url = 'http://127.0.0.1:' + port
  for (let i = 0; i < 100; i++) {
    if (app.exitCode !== null) throw Error('diagnostic window exited')
    const targets = await fetch(url + '/json/list')
      .then((r) => r.json())
      .catch(() => [])
    if (targets.some((t) => t.type === 'page' && t.url.includes('wails.localhost'))) break
    await delay(400)
  }
  browser = await chromium.connectOverCDP(url, { timeout: 15000 })
  let page
  for (let i = 0; i < 100 && !page; i++) {
    page = browser
      .contexts()
      .flatMap((c) => c.pages())
      .find((p) => p.url().includes('wails.localhost'))
    if (!page) await delay(150)
  }
  assert(page, 'WebView2 did not open the diagnostics UI')
  page.setDefaultTimeout(18000)
  page.on('pageerror', (e) => console.error(e.message))
  await page.locator('#path').fill(join(root, 'peer.exe'))
  await page.locator('#args').fill('-test.run=^TestDiagnosticPeer$')
  for (const active of [false, true]) {
    if (active) {
      await page.check('#active')
      await page.check('#change')
      await page.fill('#target', 'private-alternate')
    }
    await page.click('#run')
    if (active) await page.click('#confirm')
    await page.click('#preview')
    const raw = await page.innerText('#json')
    const report = JSON.parse(raw)
    assert.equal(report.mode, active ? 'active' : 'static')
    assert.equal(report.prompts, active ? 2 : 0)
    assert.equal(report.result, 'completed')
    assert(!raw.includes('private-') && !raw.includes('peer.exe'))
    if (active) assert(report.checks.some((c) => c.key === 'memory' && c.status === 'passed'))
    await page.click('#close')
    console.log('ACP diagnostics', report.mode, report.result)
  }
} finally {
  if (browser) await browser.close().catch(() => {})
  app.kill()
}
