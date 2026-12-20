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

const activate = (page, name) =>
  page.getByRole('button', { name, exact: true }).first().press('Enter')
async function checkComposer(page) {
  const box = await page.locator('.write-space .composer').boundingBox()
  const size = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))
  assert(box && box.y > 0 && box.y + box.height <= size.height && box.x + box.width <= size.width)
  console.log('Composer visible', size, box)
}
// Inspect the same read-only checkpoint consumed at startup. Preview runs
// use their own storage and never count as native SQLite evidence.
const checkpoint = (page) =>
  page.evaluate(async () => {
    const raw = window.wails
      ? await window.wails.Call.ByName(
          'argus.local/desktop/internal/storage.LocalData.LoadWorkspace',
        )
      : localStorage.getItem('argus.preview.snapshot')
    return JSON.parse(raw).snapshot
  })
let previous
const queuedAfterRestart = '整理恢复登录的测试建议。'
const orbit = 'D:\\Projects\\orbit-web'
const nova = 'D:\\Projects\\nova-api'
const title = '检查登录超时后无法重新登录的问题，并补充回归测试。'
const question = 'GitHub 登录遇到同邮箱账号，如何处理？'
const model = 'GPT-5.3-Codex'
const settled = (page) => page.locator('.window[aria-busy=false]').waitFor()
const combo = (page, name) => page.getByRole('combobox', { name, exact: true })
async function chooseProject(page, path) {
  await page.getByRole('dialog').getByText(path, { exact: true }).click()
  await page.locator('.project-page').waitFor()
  await settled(page)
}

await run(async (page, click, capture) => {
  await page.setViewportSize(size)
  if (!(await page.locator('.scan').isVisible())) await click('重新检测')
  await capture('scan')
  await page.locator('.agent-card').waitFor()
  await capture('connect')
  await combo(page, '默认模型').click()
  await capture('default-menu')
  await combo(page, '默认模型').press('Escape')
  await activate(page, '连接 Codex')
  await page.getByText('初始化完成，已接入 1 个 Agent').waitFor()
  await capture('home')
  await activate(page, '打开本地项目')
  await capture('picker')
  await chooseProject(page, orbit)
  await capture('empty')
  await page.locator('.project-page header button').click()
  const input = page.getByRole('textbox', { name: '任务草稿' })
  await input.fill(title)
  await click('添加项目')
  await chooseProject(page, nova)
  await click('Orbit Web ' + orbit)
  await settled(page)
  assert.equal(await page.locator('.project-row').count(), 2)
  assert.equal(await page.locator('.project-row').first().innerText(), 'Orbit Web')
  await activate(page, '在 Orbit Web 新建会话')
  await settled(page)
  assert.equal(await input.inputValue(), title)
  const project = combo(page, '当前项目')
  await project.click()
  await capture('project-menu')
  await page.getByRole('option', { name: /Nova API/ }).click()
  await settled(page)
  await input.fill('核对登录接口')
  await project.click()
  await page.getByRole('option', { name: /Orbit Web/ }).click()
  await settled(page)
  assert.equal(await input.inputValue(), title)
  await capture('draft')
  const picker = combo(page, '固定模型')
  await picker.click()
  await page.getByRole('option', { name: model }).click()
  await settled(page)
  await picker.click()
  await page.getByRole('option', { name: 'GPT-5.4' }).hover()
  assert.equal(await page.getByRole('option', { selected: true }).innerText(), model)
  await capture('model-light', true)
  await picker.press('Escape')
  await input.press('Enter')
  const composer = page.getByRole('textbox', { name: '消息草稿' })
  await composer.waitFor()
  await page.getByText(question, { exact: true }).waitFor()
  await checkComposer(page)
  await capture('thread')
  await page.getByRole('radio').last().press('Space')
  assert(await page.getByRole('radio').last().isChecked())
  await click('在 Nova API 新建会话')
  await settled(page)
  assert.equal(await input.inputValue(), '核对登录接口')
  await input.fill(title)
  await click('发送')
  await page.locator('article .reply p').filter({ hasText: '已定位' }).waitFor()
  await capture('stream')
  await activate(page, '停止')
  await page.getByRole('button', { name: '重试分析' }).waitFor()
  await capture('stopped')
  await activate(page, '重试分析')
  await page.locator('.thread-title .running').waitFor()
  await click('Orbit Web ' + orbit)
  await settled(page)
  await page.locator('.session-row').click()
  await page.getByText(question, { exact: true }).waitFor()
  assert(await page.getByRole('radio').last().isChecked())
  await composer.fill('我还想确认超时后的重试逻辑。')
  await composer.evaluate((el) => el.setSelectionRange(3, 7))
  await page.locator('nav b').filter({ hasText: '2' }).waitFor()
  await page.setViewportSize({ width: 1080, height: 720 })
  await checkComposer(page)
  await capture('compact-question')
  const openInbox = page.locator('nav button').filter({ hasText: '待处理' })
  await openInbox.press('Enter')
  const row = page.locator('.inbox-row').filter({ hasText: 'Nova API' })
  await row.press('Enter')
  await page.locator('.return-list:focus').waitFor()
  await capture('compact-inbox')
  await page.keyboard.press('Enter')
  await page.locator('.inbox-row:focus').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.write-space textarea:focus').waitFor()
  assert.deepEqual(await composer.evaluate((el) => [el.selectionStart, el.selectionEnd]), [3, 7])
  await page.setViewportSize(size)
  await openInbox.press('Enter')
  const inbox = page.locator('.inbox-view')
  await inbox.locator('.inbox-row').filter({ hasText: 'Nova API' }).click()
  await inbox.getByRole('radio').first().check()
  await capture('inbox')
  await activate(page, '确认并继续')
  await settled(page)
  await click('已处理')
  await inbox.locator('.answered').waitFor()
  await capture('handled')
  await page.keyboard.press('Escape')
  await composer.waitFor()
  assert.equal(await composer.inputValue(), '我还想确认超时后的重试逻辑。')
  await page.locator('.write-space textarea:focus').waitFor()
  await click('新建会话')
  await input.fill('接入 GitHub 登录')
  await click('发送')
  await page.getByText(question, { exact: true }).waitFor()
  await page.getByRole('radio').first().press('Space')
  await capture('choice')
  await activate(page, '确认选择')
  await page.locator('.thread-title .completed').waitFor()
  await capture('answered')
  await composer.fill('检查授权过期后重新登录的流程。')
  await composer.press('Shift+Enter')
  await page.keyboard.insertText('包括回调参数。')
  assert.equal(await composer.inputValue(), '检查授权过期后重新登录的流程。\n包括回调参数。')
  await capture('compose')
  await composer.press('Enter')
  await page.locator('.thread-title .running').waitFor()
  await composer.fill('列出登录流程的回归测试用例。')
  await composer.press('Enter')
  await page.locator('.queued').waitFor()
  await composer.fill('先看超时后的状态清理。')
  await capture('queued')
  await page.locator('.guide').click()
  await page
    .locator('article')
    .getByText(/已调整检查顺序/)
    .waitFor()
  await capture('guided')
  await page.locator('article .user-message').filter({ hasText: '列出登录流程' }).waitFor()
  await page.locator('.thread-title .completed').waitFor()
  await capture('finished')
  await click('Orbit Web ' + orbit)
  await settled(page)
  assert.equal(await page.locator('.session-row').count(), 2)
  await capture('project')
  await page.getByRole('searchbox').fill('无法重新登录')
  await page.locator('.session-row').click()
  await page.getByText(question, { exact: true }).waitFor()
  assert.equal(await composer.inputValue(), '我还想确认超时后的重试逻辑。')
  assert.equal(await page.locator('article h3 small').innerText(), model)
  await click('设置')
  await click('深色')
  await capture('appearance')
  await click('应用')
  await page.locator('html[data-theme=dark]').waitFor({ state: 'attached' })
  previous = await checkpoint(page)
  assert.equal(previous.sessions.filter((s) => s.pending).length, 1)
  await click('收起项目栏')
  await page.getByRole('button', { name: '展开项目栏' }).waitFor()
})
assert(statSync(join(home, '.argus/db/argus.db')).size > 0)
await run(async (page, click, capture) => {
  await page.locator('html[data-theme=dark]').waitFor({ state: 'attached' })
  await page.getByRole('button', { name: '展开项目栏' }).waitFor()
  await page.getByText(question, { exact: true }).waitFor()
  assert.equal(await page.locator('.thread-title strong').innerText(), title)
  assert.equal(await page.locator('article h3 small').innerText(), model)
  assert.equal(await page.locator('.user-message').count(), 1)
  await page.getByRole('textbox', { name: '消息草稿' }).waitFor()
  const composer = page.getByRole('textbox', { name: '消息草稿' })
  assert.equal(await composer.inputValue(), '')
  assert.equal(await page.getByRole('radio', { checked: true }).count(), 0)
  assert.deepEqual(await checkpoint(page), previous)
  await capture('reopened')
  await page.setViewportSize(size)
  await click('展开项目栏')
  await settled(page)
  assert.equal(await page.locator('nav b').innerText(), '1')
  await capture('dark')
  const original = previous.sessions.find((s) => s.pending)
  const source = original.pending
  await page.getByRole('radio').last().press('Space')
  await activate(page, '确认选择')
  await page.locator('.thread-title .completed').waitFor()
  const current = await checkpoint(page)
  const restored = current.sessions.find((s) => s.id === original.id)
  const answers = restored.messages.filter((m) => m.answer)
  assert.equal(answers.length, 1)
  assert.equal(restored.threadId, original.threadId)
  for (const key of ['sessionId', 'turnId', 'requestId', 'revision'])
    assert.equal(answers[0].answer[key], source[key])
  assert.equal(current.sessions.filter((s) => s.pending).length, 0)
  assert.deepEqual(
    current.sessions.filter((s) => s.id !== restored.id),
    previous.sessions.filter((s) => s.id !== original.id),
  )
  await capture('restored-answer')
  await composer.fill('检查授权超时后的状态。')
  await composer.press('Enter')
  await page.locator('.thread-title .running').waitFor()
  await settled(page)
  await composer.fill(queuedAfterRestart)
  await composer.press('Enter')
  await page.locator('.queued').waitFor()
  await settled(page)
  await activate(page, '停止')
  await page.locator('.thread-title .stopped').waitFor()
  await settled(page)
  previous = await checkpoint(page)
  await capture('queue-paused')
})
await run(async (page, click, capture) => {
  await page.setViewportSize(size)
  await page.locator('.thread-title .stopped').waitFor()
  await page.getByRole('button', { name: '继续队列' }).waitFor()
  assert.deepEqual(await checkpoint(page), previous)
  await checkComposer(page)
  await capture('restored-queue')
  await activate(page, '继续队列')
  await page.locator('.thread-title .completed').waitFor()
  assert.equal(
    await page.locator('.user-message').filter({ hasText: queuedAfterRestart }).count(),
    1,
  )
  assert.equal(await page.locator('article .answered').count(), 1)
  assert.equal(await page.locator('.queued').count(), 0)
  await capture('queue-complete')
  await click('新建会话')
  await settled(page)
  const picker = combo(page, '固定模型')
  await picker.press('Enter')
  await page.getByRole('listbox').waitFor()
  await capture('model-dark')
  await picker.press('Escape')
  await click('Orbit Web ' + orbit)
  await settled(page)
  await page.getByRole('searchbox').fill('无法重新登录')
  await page.locator('.session-row').click()
  await settled(page)
})
console.log('Windows desktop journey completed with SQLite persistence.')

await run(async (page, click, capture) => {
  await page.setViewportSize(size)
  await page.locator('.thread-title .completed').waitFor()
  await click('生成分析报告')
  const card = page.locator('.report-card').last()
  await card.waitFor()
  await capture('report-card')
  await click('查看报告')
  const modal = page.getByRole('dialog')
  await modal.getByRole('heading', { name: '根因' }).waitFor()
  await modal.getByRole('button', { name: '复制模拟路径' }).click()
  await modal.getByText(/已选中模拟路径/).waitFor()
  assert(await modal.locator('input').evaluate((el) => el.selectionEnd === el.value.length))
  await capture('report-preview')
  await click('完成')
  await modal.waitFor({ state: 'hidden' })
})
await run(async (page, click, capture) => {
  await page.setViewportSize(size)
  await page.locator('.review').waitFor()
  const before = await checkpoint(page)
  const original = before.sessions.find((s) => s.pending?.kind === 'proposal')
  await capture('approve-v1')
  await click('拒绝方案')
  await page.locator('.thread-title .idle').waitFor()
  assert.equal(
    (await checkpoint(page)).sessions.find((s) => s.id === original.id).changes.length,
    0,
  )
  await click('重新生成报告')
  await page.locator('.review-caption').filter({ hasText: 'v2' }).waitFor()
  await page.locator('nav button').filter({ hasText: '待处理' }).click()
  await page.locator('.inbox-view .review').waitFor()
  await capture('approve-v2-inbox')
  await click('批准在原会话修复')
  await settled(page)
  await page.keyboard.press('Escape')
  await page.locator('article .permission').waitFor()
  const after = (await checkpoint(page)).sessions.find((s) => s.id === original.id)
  assert.equal(after.threadId, original.threadId)
  assert.equal(after.pending.kind, 'command')
  assert.equal(after.verification.status, 'notRun')
  assert.equal(after.reports.length, 2)
  assert.deepEqual(
    after.changes.map((c) => c.path),
    after.reports[1].files,
  )
  await capture('repair-authorization')
})
await run(async (page, click, capture) => {
  await page.setViewportSize(size)
  const prompt = page.locator('article .permission')
  await prompt.waitFor()
  const original = (await checkpoint(page)).sessions.find((s) => s.pending?.kind === 'command')
  assert.equal(await prompt.locator('code').textContent(), original.pending.command)
  await click('稍后处理')
  await click('查看待授权命令')
  await page.locator('nav button').filter({ hasText: '待处理' }).click()
  await page.locator('.inbox-view .permission').waitFor()
  await capture('command-inbox')
  await click('仅允许本次')
  await settled(page)
  await click('已处理')
  await page.locator('.inbox-row').filter({ hasText: '命令决定' }).first().click()
  await page.locator('.inbox-content .answered').filter({ hasText: '仅本次' }).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.thread-title .completed').waitFor()
  const current = (await checkpoint(page)).sessions.find((s) => s.id === original.id)
  assert.equal(current.verification.status, 'passed')
  assert.deepEqual(current.messages.at(-1).decision.request, original.pending)
  assert.equal(current.outcomes.length, 1)
  await capture('command-approved')
})
await run(async (page, click, capture) => {
  await page.setViewportSize(size)
  const input = page.getByRole('textbox', { name: '消息草稿' })
  await input.fill('保留未发送的核对意见。')
  await click('查看差异')
  const inspector = page.locator('.inspector')
  await inspector.locator('.added').first().waitFor()
  await capture('result-diff')
  await click('src/login-form.tsx')
  await inspector.getByText('TSX', { exact: true }).waitFor()
  await inspector.locator('.source-viewport:visible .syntax-keyword').first().waitFor()
  assert.equal(
    await inspector
      .locator('.source-viewport:visible .source-row')
      .first()
      .locator(':scope > span')
      .innerText(),
    '1',
  )
  await capture('result-tsx')
  await click('关闭代码页')
  await click('验证输出')
  await inspector.locator('.test-state.passed').waitFor()
  await capture('result-test')
  await click('关闭修复详情')
  assert.equal(await input.inputValue(), '保留未发送的核对意见。')
})
