// One ordinary desktop journey on a fresh Windows runner. Never attach to a user's browser.
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'

if (process.platform !== 'win32' || process.env.GITHUB_ACTIONS !== 'true')
  throw Error('Requires the Windows CI runner')
const home = mkdtempSync(join(process.env.RUNNER_TEMP, 'Argus-'))
const evidence = resolve('../build/screens')
mkdirSync(evidence, { recursive: true })
const size = { width: 1340, height: 836 }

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
    const pages = browser.contexts().flatMap((c) => c.pages())
    console.log(
      'WebView2',
      browser.version(),
      pages.map((p) => p.url()),
    )
    page = pages.find((p) => new URL(p.url()).hostname === 'wails.localhost')
    assert(page, 'Argus WebView2 was not found')
    page.setDefaultTimeout(12000)
    page.on('pageerror', (e) => console.error(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text())
    })
    await page.locator('[data-host=windows]').waitFor()
    const click = async (name) => page.getByRole('button', { name, exact: true }).first().click()
    const capture = async (name, keepHover = false) => {
      if (!keepHover) await page.mouse.move(1, 1)
      await page.evaluate(() => document.fonts.ready)
      await delay(300)
      await page.screenshot({ path: join(evidence, name + '.png'), scale: 'css' })
    }
    console.log(
      'Native client area',
      await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]),
    )
    await journey(page, click, capture)
    await page.locator('[aria-busy=false]').waitFor()
    const exited = once(app, 'exit', { signal: AbortSignal.timeout(15000) })
    // Closing the native window also disposes the connected WebView.
    await click('关闭窗口').catch(() => {})
    const [code] = await exited
    assert.equal(code, 0)
  } catch (error) {
    if (page && !page.isClosed())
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

await run(async (page, click, capture) => {
  await capture('startup')
  await page.setViewportSize(size)
  await click('接入 Agent')
  await click('连接 Codex')
  await page.getByText('初始化完成，已接入 1 个 Agent').waitFor()
  await capture('home')
  for (const selector of ['.titlebar', 'aside', '.toolbar', '.open', '.cta']) {
    console.log(selector, await page.locator(selector).boundingBox())
  }
  await click('打开本地项目')
  await capture('picker')
  await page.getByText('D:\\Projects\\orbit-web', { exact: true }).click()
  await page.getByRole('textbox').fill('检查登录超时后无法重新登录的问题，并补充回归测试。')
  await capture('draft')
  const picker = page.getByRole('combobox', { name: '固定模型' })
  await picker.click()
  await page.getByRole('option', { name: 'GPT-5.3-Codex' }).click()
  await page.locator('[aria-busy=false]').waitFor()
  await picker.click()
  await page.getByRole('option', { name: 'GPT-5.4' }).hover()
  assert.equal(await page.getByRole('option', { selected: true }).innerText(), 'GPT-5.3-Codex')
  await capture('model-light', true)
  await picker.press('Escape')
  await page.locator('[aria-busy=false]').waitFor()
  await click('设置')
  await click('深色')
  await capture('appearance')
  await click('应用')
  await page.locator('html[data-theme=dark]').waitFor({ state: 'attached' })
  await click('收起项目栏')
  await page.getByRole('button', { name: '展开项目栏' }).waitFor()
})
assert(statSync(join(home, '.argus/db/argus.db')).size > 0)
await run(async (page, click, capture) => {
  await page.locator('html[data-theme=dark]').waitFor({ state: 'attached' })
  await page.getByRole('button', { name: '展开项目栏' }).waitFor()
  assert.equal(await page.locator('.context button').innerText(), 'Orbit Web')
  assert.equal(await page.locator('.model-name').innerText(), 'GPT-5.3-Codex')
  await capture('reopened')
  await page.setViewportSize(size)
  await click('展开项目栏')
  await page.getByRole('button', { name: '设置' }).waitFor()
  await capture('dark')
  const picker = page.getByRole('combobox', { name: '固定模型' })
  await picker.press('Enter')
  await page.getByRole('listbox').waitFor()
  await capture('model-dark')
  await picker.press('Escape')
})
console.log('Windows desktop journey completed with SQLite persistence.')
