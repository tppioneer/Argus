// Exercise the development UI, in a new local browser context.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { walkthrough } from './desktop-journey.mjs'
import { continuity } from './continuity.mjs'
import { checkMessageSources } from './source-journey.mjs'
import { historyPreview } from './history-journey.mjs'
import { scheduleJourney, providerDelay } from './schedule-journey.mjs'
import { focusJourney } from './focus-journey.mjs'
import { scopeJourney } from './scope-journey.mjs'
import { overviewJourney } from './overview-journey.mjs'
import { reportsJourney } from './reports-journey.mjs'
import { revisionJourney } from './revision-journey.mjs'
import { allocationJourney } from './allocation-journey.mjs'
const journeySuite = process.argv.includes('--allocation')
  ? allocationJourney
  : process.argv.includes('--reports')
    ? reportsJourney
    : process.argv.includes('--revision')
      ? revisionJourney
      : process.argv.includes('--overview')
        ? overviewJourney
        : process.argv.includes('--scope')
          ? scopeJourney
          : process.argv.includes('--focus')
            ? focusJourney
            : process.argv.includes('--limits')
              ? providerDelay
              : process.argv.includes('--schedule')
                ? scheduleJourney
                : process.argv.includes('--history')
                  ? historyPreview
                  : process.argv.includes('--continuity')
                    ? continuity
                    : walkthrough

const evidence = resolve('../build/preview-screens')
mkdirSync(evidence, { recursive: true })
const site = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
let browser
try {
  await site.listen()
  const address = site.httpServer.address()
  assert(address && typeof address === 'object')
  browser = await chromium.launch(
    process.env.ARGUS_CHROMIUM
      ? { executablePath: process.env.ARGUS_CHROMIUM }
      : process.platform === 'win32'
        ? { channel: 'msedge' }
        : {},
  )
  const context = await browser.newContext({ viewport: { width: 1340, height: 836 } })
  const run = async (journey) => {
    const page = await context.newPage()
    const errors = []
    page.setDefaultTimeout(15000)
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('http://127.0.0.1:' + address.port)
    await page.locator('[data-host=preview]').waitFor()
    const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
    async function capture(name, keepHover = false) {
      if (!keepHover) await page.mouse.move(1, 1)
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(300)
      await page.screenshot({ path: join(evidence, name + '.png'), scale: 'css' })
      console.log('Preview', name)
    }
    await journey(page, click, capture)
    await page.locator('[aria-busy=false]').waitFor()
    assert.deepEqual(errors, [])
    await page.close()
  }
  await journeySuite(run)
  if (journeySuite === continuity) await checkMessageSources(run)
  console.log('Chromium preview completed with isolated browser storage.')
} finally {
  await browser?.close()
  await site.close()
}
