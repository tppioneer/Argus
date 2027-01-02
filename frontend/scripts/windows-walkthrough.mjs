// One ordinary desktop journey on a fresh Windows runner. Never attach to a user's browser.
import { boardJourney } from './board-journey.mjs'
import { liveJourney } from './live-journey.mjs'
import { walkthrough } from './desktop-journey.mjs'
import { continuity } from './continuity.mjs'
import { checkMessageSources } from './source-journey.mjs'
import { historyPreview } from './history-journey.mjs'
import { handoffJourney } from './handoff-journey.mjs'
import { worktreeJourney } from './allocation-journey.mjs'
import { scheduleJourney } from './schedule-journey.mjs'
import { focusJourney } from './focus-journey.mjs'
import { scopeJourney } from './scope-journey.mjs'
import { overviewJourney } from './overview-journey.mjs'
import { reportsJourney } from './reports-journey.mjs'
import { revisionJourney } from './revision-journey.mjs'
import { nativeDisplay } from './native-display.mjs'
const suites = new Map([
  ['--live', liveJourney],
  ['--boards', boardJourney],
  ['--boards-direct', boardJourney],
  ['--native-display', nativeDisplay],
  ['--reports', reportsJourney],
  ['--revision', revisionJourney],
  ['--overview', overviewJourney],
  ['--scope', scopeJourney],
  ['--focus', focusJourney],
  ['--schedule', scheduleJourney],
  ['--worktree', worktreeJourney],
  ['--handoff', handoffJourney],
  ['--history', historyPreview],
  ['--continuity', continuity],
])
const soak = process.argv[2] === '--live' && process.env.ARGUS_CHAT_SOAK === '1'
const journeySuite = soak ? (await import('./chat-soak.mjs')).chatSoak : process.argv[2] ? suites.get(process.argv[2]) : walkthrough
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { writeFileSync, mkdirSync, mkdtempSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'

if (process.platform !== 'win32' || process.env.GITHUB_ACTIONS !== 'true')
  throw Error('Requires the Windows CI runner')
assert(journeySuite, 'Unknown Windows walkthrough')
const home = mkdtempSync(join(process.env.RUNNER_TEMP, 'Argus-'))
const evidence = resolve(
  journeySuite === nativeDisplay ? '../build/native-display' : '../build/screens',
)
mkdirSync(evidence, { recursive: true })

async function run(journey) {
  const listener = createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const port = listener.address().port
  await new Promise((done) => listener.close(done))
  const app = spawn(resolve('../build/capture/Argus.exe'), [], {
    stdio: 'inherit',
    env: {
      ...process.env,
      USERPROFILE: home,
      ARGUS_BOARD_CAPTURE_HOME: journeySuite === boardJourney ? home : '',
      ARGUS_CAPTURE_PORT: String(port),
    },
  })
  let browser, page
  try {
    const url = 'http://127.0.0.1:' + port
    for (let i = 0; i < 90; i++) {
      if (app.exitCode !== null) throw Error('Argus exited during startup: ' + app.exitCode)
      const targets = await fetch(url + '/json/list')
        .then((r) => r.json())
        .catch(() => [])
      if (targets.some((t) => t.type === 'page' && t.url.includes('wails.localhost'))) break
      await delay(400)
    }
    browser = await chromium.connectOverCDP(url, { timeout: 15000 })
    // The first CDP frame snapshot may still be about:blank after the target
    // list has announced wails.localhost. Wait on this process only.
    const deadline = Date.now() + 15000
    while (!page && Date.now() < deadline) {
      if (app.exitCode !== null) throw Error('Argus exited during navigation: ' + app.exitCode)
      page = browser
        .contexts()
        .flatMap((c) => c.pages())
        .find(
          (p) =>
            !p.isClosed() &&
            URL.canParse(p.url()) &&
            new URL(p.url()).hostname === 'wails.localhost',
        )
      if (!page) await delay(100)
    }
    assert(page, 'Argus WebView2 did not navigate to wails.localhost')
    console.log('WebView2', browser.version(), page.url())
    page.setDefaultTimeout(12000)
    page.on('pageerror', (e) => console.error(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text())
    })
    await page.locator('[data-host=windows]').waitFor()
    if (!soak && journeySuite !== boardJourney && journeySuite !== liveJourney && (await page.locator('[data-source=live]').count())) {
      await page.getByRole('button', { name: '切换到 Mock' }).click()
      await page.locator('[data-source=mock]').waitFor()
    }
    const click = async (name) => page.getByRole('button', { name, exact: true }).first().click()
    const capture = async (name, keepHover = false, png) => {
      if (!keepHover) await page.mouse.move(1, 1)
      await page.evaluate(() => document.fonts.ready)
      await delay(300)
      const path = join(evidence, name + '.png')
      if (png) writeFileSync(path, png)
      else await page.screenshot({ path, scale: 'css' })
    }
    console.log(
      'Native client area',
      await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]),
    )
    await journey(page, click, capture, {
      // Only the disposable soak host can suspend automation while its UI stays up.
      ...(soak && {
        disconnected: async (measure) => {
          await browser.close()
          assert(!browser.isConnected())
          await measure()
          assert.equal(app.exitCode, null)
          browser = await chromium.connectOverCDP(url, { timeout: 15000 })
          page = browser.contexts().flatMap(c => c.pages()).find(p =>
            URL.canParse(p.url()) && new URL(p.url()).hostname === 'wails.localhost')
          assert(page, 'Expected the same WebView after reconnect')
          return page
        },
      }),
      pid: app.pid,
      evidence,
      version: browser.version(),
      home,
    })
    await page.locator('[aria-busy=false]').waitFor()
    const exited = once(app, 'exit', { signal: AbortSignal.timeout(15000) })
    // Closing the native window also disposes the connected WebView.
    await click('关闭窗口').catch(() => {})
    const [code] = await exited
    assert.equal(code, 0)
  } catch (error) {
    if (!soak && page && !page.isClosed())
      console.error(
        await page
          .locator('body')
          .innerText({ timeout: 3000 })
          .catch(() => ''),
      )
    throw error
  } finally {
    if (app.exitCode === null) app.kill()
    await browser?.close().catch(() => {})
  }
}

if (soak) await journeySuite(run, home)
else await journeySuite(run)
if (journeySuite === continuity) await checkMessageSources(run)
assert(statSync(join(home, '.argus/db/mock.db')).size > 0)
console.log('Windows desktop journey completed with SQLite persistence.')
