// Isolated browser UI acceptance. No mock control channel in the shipping client.
import { displayJourney } from './display-journey.mjs'
import { deliveryJourney } from './delivery-journey.mjs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const display = process.argv.includes('--display')
const output = resolve(display ? '../build/display-screens' : '../build/recovery-screens')
mkdirSync(output, { recursive: true })
const site = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
let browser
try {
  await site.listen()
  const address = site.httpServer.address()
  assert(address && typeof address !== 'string')
  const options = process.env.ARGUS_CHROMIUM
    ? { executablePath: process.env.ARGUS_CHROMIUM }
    : process.platform === 'win32'
      ? { channel: 'msedge' }
      : {}
  browser = await chromium.launch(options)
  const page = await browser.newPage({ viewport: { width: 1340, height: 836 } })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (err) => {
    errors.push(err.message)
    console.error(err.message)
  })
  const delivery = process.argv.includes('--delivery')
  await page.goto(
    'http://127.0.0.1:' +
      address.port +
      '/scripts/recovery.html' +
      (display ? '?display' : delivery ? '?delivery' : ''),
  )
  await page.locator('[data-host=preview]').waitFor()
  const button = (name) => page.getByRole('button', { name, exact: true }).first()
  const click = (name) => button(name).click()
  const seen = (text) => page.getByText(text, { exact: true }).first().waitFor()
  const ready = () => page.locator('.window[aria-busy=false]').waitFor()
  const step = (action) =>
    page.evaluate(
      async (action) => (await import('/scripts/recovery-host.tsx')).driver[action](),
      action,
    )
  const snapshot = () => step('state')
  const capture = async (name) => {
    await ready()
    await page.mouse.move(1, 1)
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: join(output, name + '.png') })
    console.log('Recovery UI', name)
  }
  if (display) {
    await displayJourney({ page, ready, click, step, snapshot, capture, output })
    assert.deepEqual(errors, [])
  } else if (delivery) {
    await deliveryJourney({ page, button, click, ready, step, snapshot, capture })
    assert.deepEqual(errors, [])
  } else {
    await seen('未安装 Codex')
    await capture('agent-missing')
    await click('重新检测')
    await step('signedOut')
    await seen('请先登录 Codex')
    await capture('agent-signed-out')
    await click('重新检测')
    await step('available')
    await click('连接 Codex')
    await seen('模拟连接失败，请重新检测。')
    await capture('agent-retry')
    await click('重新检测')
    await seen('仅使用模拟数据，不会启动本机程序。')
    await click('连接 Codex')
    await click('打开本地项目')
    const choose = (path) => page.getByRole('dialog').getByText(path, { exact: true }).click()
    await choose('D:\\Projects\\orbit-web')
    await page.locator('.project-page').waitFor()
    await click('添加项目')
    await page.getByRole('dialog').waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await click('添加项目')
    await choose('D:\\Previous\\nova-api')
    await page.locator('dialog [role=alert]').waitFor()
    await capture('project-unavailable')
    await page.keyboard.press('Escape')
    await page.locator('.project-page h1').filter({ hasText: 'Orbit Web' }).waitFor()
    const opened = await snapshot()
    assert.deepEqual(
      opened.snapshot.projects.map((p) => p.id),
      ['orbit'],
    )
    assert.equal(opened.snapshot.sessions.length, 0)
    assert.equal(opened.counts.send, undefined)
    await page.locator('.project-page header .primary').click()
    const input = page.getByRole('textbox', { name: '任务草稿' })
    const text = '分析 GitHub 登录回调处理。'
    await input.fill(text)
    await step('updateModels')
    await seen('原模型不可用')
    await input.press('Enter')
    assert(await button('发送').isDisabled())
    assert.equal((await snapshot()).counts.createSession, undefined)
    await capture('model-refresh')
    await page.getByRole('combobox', { name: '固定模型' }).click()
    await page.getByRole('option', { name: /^GPT-5[.]3-Codex/ }).click()
    await click('发送')
    await seen('模拟执行者暂未收到消息，请重新发送。')
    await capture('send-again')
    assert.equal(await input.inputValue(), text)
    const id = (await snapshot()).snapshot.sessions[0].id
    await input.press('Enter')
    await page.locator('.thread-title .running').waitFor()
    await step('advance')
    await step('pause')
    await seen('模拟分析中断，请重试。')
    await capture('analysis-again')
    const stopped = await snapshot()
    assert.equal(stopped.counts.createSession, 1)
    assert.equal(stopped.counts.send, 2)
    assert.equal(stopped.snapshot.sessions[0].id, id)
    await click('重试分析')
    await page.locator('.thread-title .running').waitFor()
    for (let i = 0; i < 4; i++) await step('advance')
    await page.getByRole('radio').first().check()
    await click('确认选择')
    await ready()
    for (let i = 0; i < 3; i++) await step('advance')
    await click('生成分析报告')
    await page.locator('.thread-title .running').waitFor()
    await step('pause')
    await seen('本轮报告生成中断。')
    await capture('report-again')
    const failed = await snapshot()
    assert.equal(failed.snapshot.sessions[0].pending, null)
    assert.equal(failed.snapshot.sessions[0].reports.length, 0)
    await click('重试生成报告')
    await page.locator('.thread-title .running').waitFor()
    await step('advance')
    await step('noPath')
    await click('查看报告')
    const modal = page.getByRole('dialog')
    await modal.getByRole('button', { name: '复制模拟路径' }).click()
    await modal.getByText('未取得模拟路径，仍可查看报告。').waitFor()
    await modal.getByRole('heading', { name: '根因' }).waitFor()
    await capture('report-path')
    await page.keyboard.press('Escape')
    await click('批准在原会话修复')
    await page.locator('.thread-title .running').waitFor()
    await step('advance')
    await click('仅允许本次')
    await page.locator('.test-state.failed').waitFor()
    await click('查看验证输出')
    await page.locator('.inspector .test-state.failed').waitFor()
    await capture('verification-failed')
    const done = await snapshot()
    assert.equal(done.counts.send, 3)
    assert.equal(done.counts.generateReport, 2)
    assert.equal(done.snapshot.sessions.length, 1)
    const session = done.snapshot.sessions[0]
    assert.equal(session.id, id)
    assert.equal(session.modelId, 'GPT-5.3-Codex')
    assert.equal(session.reports.length, 1)
    assert.equal(session.outcomes[0].verification.status, 'failed')
    assert.equal(session.outcomes[0].reportId, session.reports[0].id)
    assert.deepEqual(session.outcomes[0].changes, session.changes)
    await step('save')
    await page.reload()
    await page.locator('.test-state.failed').waitFor()
    assert.equal(await page.locator('article h3 small').first().innerText(), 'GPT-5.3-Codex')
    const restored = await snapshot()
    assert.deepEqual(restored.snapshot, done.snapshot)
    assert.deepEqual(restored.counts, {})
    await capture('recovered')
    assert.deepEqual(errors, [])
    console.log('Browser recovery journey complete. One session, one report, one result.')
  }
} finally {
  await browser?.close()
  await site.close()
}
