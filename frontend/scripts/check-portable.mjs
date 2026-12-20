// Headless file:// check. No Vite server, browser storage or network required.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const url = new URL('../../design/prototypes/Argus-Windows.html', import.meta.url)
const executablePath =
  process.env.ARGUS_CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath })
try {
  const page = await browser.newPage({ viewport: { width: 1416, height: 900 }, locale: 'zh-CN' })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  await page.route(/^https?:/, (route) => {
    errors.push(route.request().url())
    return route.abort()
  })
  const f = page.frameLocator('#view')
  const btn = (name) => f.getByRole('button', { name, exact: true })
  const item = (route) => page.locator('#scenes [data-route="' + route + '"]')
  const select = async (route, selector) => {
    await page.locator('#toggle').click()
    await item(route).click()
    await f.locator(selector).first().waitFor()
  }
  // Managed browsers may forbid all file: navigation. Use a local fixture
  // response in that environment, still rejecting every resource request.
  const mock = 'http://127.0.0.1/Argus-Windows.html'
  const fixture = process.argv.includes('--mock-origin')
  if (fixture)
    await page.route(
      mock,
      (route) =>
        route.fulfill({ contentType: 'text/html; charset=utf-8', body: readFileSync(url) }),
      { times: 1 },
    )
  await page.goto((fixture ? mock : url.href) + '#/argus-thread.html#options')
  await f.locator('.ap-open-with').waitFor()
  assert.equal(await f.locator('.ap-open-with select').count(), 2)
  await f.getByLabel('网页链接', { exact: true }).selectOption('chrome')
  await f.getByLabel('Markdown 文档', { exact: true }).selectOption('vscode')
  await btn('完成').click()
  await select('argus-thread.html#reply', '.rr-art')
  assert.equal(await f.locator('.rr-tabs button').count(), 4)
  const field = f.locator('.composer textarea')
  await field.fill('临时文件')
  await field.press('Shift+Enter')
  await field.pressSequentially('localhost')
  await field.press('Enter')
  await f.locator('.lr-source').filter({ hasText: 'Google Chrome' }).waitFor()
  await btn('首屏复测.md').click()
  await f.locator('.toast').filter({ hasText: 'Visual Studio Code' }).waitFor()
  assert.equal(await f.locator('dialog[open]').count(), 0)
  await btn('设置').click()
  await btn('Agent 与模型').click()
  await btn('模型目录').click()
  await btn('轮询池').click()
  await btn('取消').click()
  await btn('新建会话').click()
  await f.locator('.dr-input').waitFor()
  await select('argus-modes.html#center', '.ag-prefs .ap-nav[aria-current=page]')
  await select('argus-home.html', '.fr-open')
  await select('argus-history.html#project', '.segments')
  await select('argus-bot.html#titles', '.rl-attachment,.rl-compose textarea')
  await select('argus-focus.html', '.mark-read')
  await select('argus-space.html#open', '.rc-datarow')
  await select('argus-guardrails.html#sensitive', '.gr-models')
  assert.equal(await f.locator('.gr-choice:disabled').count(), 2)
  await page.locator('#toggle').click()
  await page.locator('#reset').click()
  await f.locator('.dr-choose').waitFor()
  await select('argus-thread.html#options', '.ap-open-with')
  assert.equal(await f.getByLabel('网页链接', { exact: true }).inputValue(), 'system')
  assert.equal(page.context().pages().length, 1)
  assert.deepEqual(errors, [])
  console.log('PASS offline settings, chat, routing, 8 entry points, guardrails and reset')
} finally {
  await browser.close()
}
