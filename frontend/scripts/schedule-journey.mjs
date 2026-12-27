import { startSession } from './project-create.mjs'
import assert from 'node:assert/strict'
import { reviewAllocation } from './allocation-journey.mjs'
import { checkpoint } from './desktop-journey.mjs'

const combo = (page, name) => page.getByRole('combobox', { name, exact: true })
export async function scheduleJourney(run) {
  let prior, both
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
    await click('轮询池')
    await click('减少名额')
    await click('调度记录')
    await page.locator('.schedule-detail').waitFor()
    assert.deepEqual(await checkpoint(page), prior)
    await capture('schedule-restored')
    await click('返回设置')
    assert.equal(await page.locator('.pool-stepper strong').innerText(), '1')
    await page.keyboard.press('Escape')

    const openSettings = async () => {
      await click('设置')
      await page.getByRole('button', { name: /Agent 与模型/ }).click()
    }
    await openSettings()
    await click('接入 OpenCode')
    await page
      .getByRole('dialog', { name: '设置', exact: true })
      .getByRole('button', { name: '完成', exact: true })
      .click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await openSettings()
    await click('轮询池')
    await click('OpenCode 轮询池')
    await page.getByRole('switch', { name: 'Gemini 3.1 Pro' }).uncheck()
    await click('减少名额')
    await click('Codex 轮询池')
    assert.equal(await page.locator('.pool-stepper strong').innerText(), '2')
    await click('OpenCode 轮询池')
    assert.equal(await page.locator('.pool-stepper strong').innerText(), '1')
    await capture('opencode-pool')
    await page
      .getByRole('dialog', { name: '设置', exact: true })
      .getByRole('button', { name: '完成', exact: true })
      .click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await click('我的 Bot')
    await combo(page, '项目范围').click()
    await page.getByRole('option', { name: /Orbit Web/ }).click()
    await combo(page, '子 Agent').click()
    await page.getByRole('option', { name: 'OpenCode' }).click()
    await combo(page, '调度方式').click()
    await page.getByRole('option', { name: /自动轮询/ }).click()
    const box = page.getByRole('textbox', { name: '向小汐发送消息' })
    await box.fill('登录回调超时\n清理过期令牌')
    await box.press('Enter')
    await click('确认分发 2 项')
    const rows = page.locator('.relay-list').last().locator('.relay-row')
    await rows.last().getByText('排队中', { exact: true }).waitFor()
    assert.match(await rows.last().innerText(), /OpenCode.*并发名额已满/)
    await capture('opencode-queued')
    await rows.last().getByText('待确认', { exact: true }).waitFor({ timeout: 30000 })
    await page.locator('.window[aria-busy=false]').waitFor()
    both = await checkpoint(page)
    const tasks = both.relay.batches.at(-1).items
    assert.deepEqual(
      tasks.map((t) => t.modelId),
      ['DeepSeek V3.2', 'Claude Sonnet 4.6'],
    )
    assert.equal(both.openCode.pool.limit, 1)
    assert.equal(both.pool.last, prior.pool.last)
    const sessions = tasks.map((t) => both.sessions.find((s) => s.id === t.sessionId))
    assert(sessions.every((s) => s.agentId === 'opencode' && s.pending.kind === 'proposal'))
    assert.equal(new Set(sessions.map((s) => s.workspace.path)).size, 2)
    await click('调度记录')
    await page.locator('.schedule-list button').filter({ hasText: '清理过期令牌' }).click()
    assert.match(
      await page.locator('.schedule-result').innerText(),
      /OpenCode\s+Claude Sonnet 4\.6/,
    )
    await capture('opencode-record')
    await click('返回会话')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    assert.deepEqual(await checkpoint(page), both)
  })
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1000, height: 600 })
    await click('我的 Bot')
    await page.locator('.relay-list').last().getByText('清理过期令牌', { exact: true }).waitFor()
    assert.deepEqual(await checkpoint(page), both)
    await capture('opencode-pool-restored')
    await startSession(page)
    await combo(page, '固定模型').click()
    await page.getByRole('option', { name: /自动轮询.*OpenCode/ }).click()
    await page.locator('.draft footer').getByText('DeepSeek V3.2', { exact: true }).waitFor()
    await capture('opencode-prediction')
    assert.equal(
      await reviewAllocation(page, click, capture, 'opencode', 'DeepSeek V3.2'),
      'Claude Sonnet 4.6',
    )
  })
}

// Isolated preview only. The normal client receives saved provider timing through its snapshot.
export async function providerDelay(run) {
  await run(async (page, click, capture) => {
    await page.clock.install()
    const { createMock, projects } = await import('../dist/mock/index.js')
    const service = createMock({ agentStatus: 'connected' })
    await service.port.dispatch({ type: 'openProject', path: projects[0].path, commandId: 'open' })
    await service.port.dispatch({
      type: 'connectOpenCode',
      indexHistory: false,
      commandId: 'second-agent',
    })
    const now = Date.now()
    const { openCodeModels } = await import('../dist/client/agents.js')
    for (const model of openCodeModels) service.deferModel(model, now + 180000)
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
    await click('轮询池')
    await page
      .locator('.rotation-list')
      .getByText(/受限至/)
      .first()
      .waitFor()
    await capture('schedule-limited')
    await page.keyboard.press('Escape')
    await startSession(page)
    await combo(page, '固定模型').click()
    await page.getByRole('option', { name: /自动轮询.*Codex/ }).click()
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
    await click('轮询池')
    await click('调度记录')
    await page.locator('.schedule-detail .picked').waitFor()
    await capture('schedule-reassigned')
    await click('返回设置')
    await page.keyboard.press('Escape')
    await click('我的 Bot')
    await combo(page, '项目范围').click()
    await page.getByRole('option', { name: /Orbit Web/ }).click()
    await combo(page, '子 Agent').click()
    await page.getByRole('option', { name: 'OpenCode' }).click()
    await combo(page, '调度方式').click()
    await page.getByRole('option', { name: /自动轮询/ }).click()
    const input = page.getByRole('textbox', { name: '向小汐发送消息' })
    await input.fill('登录验证码过期')
    await input.press('Enter')
    await click('确认分发 1 项')
    await page
      .locator('.relay-row')
      .getByText(/模型受限/)
      .waitFor()
    await capture('opencode-limited')
    await page.clock.fastForward(100000)
    await page
      .locator('.relay-row')
      .getByText(/DeepSeek V3.2/)
      .waitFor()
    const state = await checkpoint(page)
    const task = state.relay.batches[0].items[0]
    assert.equal(state.sessions.find((s) => s.id === task.sessionId).agentId, 'opencode')
    assert.equal(state.pool.retryAt['GPT-5.4'], now + 300000)
    assert.equal(task.schedule.waiting.length, openCodeModels.length)
    await capture('opencode-recovered')
  })
}
