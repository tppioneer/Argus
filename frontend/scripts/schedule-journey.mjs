import assert from 'node:assert/strict'
import { checkpoint } from './desktop-journey.mjs'

const combo = (page, name) => page.getByRole('combobox', { name, exact: true })
export async function scheduleJourney(run) {
  let prior
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1340, height: 836 })
    if (!(await page.locator('.scan').isVisible())) await click('重新检测')
    await page.locator('.agent-card').waitFor()
    await click('连接 Codex')
    await page.getByText('初始化完成，已接入 1 个 Agent').waitFor()
    await click('打开本地项目')
    await page.getByRole('dialog').getByText('D:\\Projects\\orbit-web', { exact: true }).click()
    await page.locator('.project-page').waitFor()
    await click('我的 Bot')
    await combo(page, '项目范围').click()
    await page.getByRole('option', { name: /Orbit Web/ }).click()
    await combo(page, '调度方式').click()
    await page.getByRole('option', { name: /自动轮询/ }).click()
    const box = page.getByRole('textbox', { name: '向小汐发送消息' })
    await box.fill('回调超时\n同邮箱验证\n登录失效后恢复页面')
    await box.press('Enter')
    await click('确认分发 3 项')
    await page.getByText('排队中', { exact: true }).waitFor()
    await box.fill('汇总时附上各自的复测建议')
    await capture('schedule-queued')
    await click('调度记录')
    await page.locator('.schedule-list button').filter({ hasText: '登录失效后恢复页面' }).click()
    await page.locator('.schedule-detail .picked').waitFor({ timeout: 20000 })
    await page
      .locator('.schedule-detail')
      .getByText(/名额已满/)
      .waitFor()
    assert.equal(await page.locator('.schedule-list button').count(), 3)
    await capture('schedule-record')
    await page.setViewportSize({ width: 1000, height: 600 })
    await capture('schedule-compact')
    await click('返回会话')
    assert.equal(await box.inputValue(), '汇总时附上各自的复测建议')
    await page.locator('.relay-row').last().getByText('待确认').waitFor({ timeout: 20000 })
    prior = await checkpoint(page)
    const items = prior.relay.batches[0].items
    assert.equal(items[2].schedule.waiting[0].kind, 'capacity')
    assert.equal(items[2].schedule.assigned.checks.at(-1).model, items[2].modelId)
  })
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1340, height: 836 })
    await click('设置')
    await page.getByRole('button', { name: /Agent 与模型/ }).click()
    await click('减少名额')
    await click('调度记录')
    await page.locator('.schedule-detail').waitFor()
    assert.deepEqual(await checkpoint(page), prior)
    await capture('schedule-restored')
    await click('返回设置')
    assert.equal(await page.locator('.pool-stepper strong').innerText(), '1')
    await page.keyboard.press('Escape')
  })
}

// Isolated preview only. The normal client receives saved provider timing through its snapshot.
export async function providerDelay(run) {
  await run(async (page, click, capture) => {
    await page.clock.install()
    const { createMock, projects } = await import('../dist/mock/index.js')
    const service = createMock({ agentStatus: 'connected' })
    await service.port.dispatch({ type: 'openProject', path: projects[0].path, commandId: 'open' })
    const now = Date.now()
    service.deferModel('GPT-5.4', now + 300000)
    service.deferModel('GPT-5.3-Codex', now + 60000)
    await page.evaluate(
      (value) => localStorage.setItem('argus.preview.snapshot', value),
      service.dump(),
    )
    await page.reload()
    await page.locator('[data-host=preview]').waitFor()
    await click('设置')
    await page.getByRole('button', { name: /Agent 与模型/ }).click()
    await page
      .locator('.pool-models')
      .getByText(/受限至/)
      .first()
      .waitFor()
    await capture('schedule-limited')
    await page.keyboard.press('Escape')
    await click('新建会话')
    await combo(page, '固定模型').click()
    await page.getByRole('option', { name: /自动轮询/ }).click()
    const box = page.getByRole('textbox', { name: '任务草稿' })
    await box.fill('登录失效后恢复页面')
    await box.press('Enter')
    await page
      .locator('article')
      .getByText(/模型受限/)
      .waitFor()
    await capture('schedule-waiting')
    const waiting = (await checkpoint(page)).sessions[0]
    await page.clock.fastForward(90000)
    await page.locator('.thread-title .running').waitFor()
    const picked = (await checkpoint(page)).sessions[0]
    assert.equal(picked.id, waiting.id)
    assert.equal(picked.modelId, 'GPT-5.3-Codex')
    assert.deepEqual(
      picked.schedule.assigned.checks.map((c) => c.kind),
      ['limited', 'assigned'],
    )
    await click('设置')
    await page.getByRole('button', { name: /Agent 与模型/ }).click()
    await click('调度记录')
    await page.locator('.schedule-detail .picked').waitFor()
    await capture('schedule-reassigned')
  })
}
