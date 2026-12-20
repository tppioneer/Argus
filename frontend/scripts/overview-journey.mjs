import assert from 'node:assert/strict'
import { checkpoint } from './desktop-journey.mjs'

export async function overviewJourney(run) {
  const size = { width: 1340, height: 836 }
  const idle = (page) => page.locator('.window[aria-busy=false]').waitFor()
  const draft = '汇总时请附各自的复测建议'
  const toggle = (page) => page.getByRole('switch', { name: '放慢新任务派发' })
  const targets = [
    '登录超时',
    '切换租户后导航失效',
    '账号关联失败',
    '回调重试',
    '退出后仍显示用户名',
  ]
  let previous
  await run(async (page, click, capture) => {
    await page.setViewportSize(size)
    if (!(await page.locator('.scan').isVisible())) await click('重新检测')
    await page.locator('.agent-card').waitFor()
    await click('连接 Codex')
    await page.getByText('初始化完成，已接入 1 个 Agent').waitFor()
    await click('打开本地项目')
    await page.getByRole('dialog').getByText('D:\\Projects\\orbit-web', { exact: true }).click()
    await page.locator('.project-page').waitFor()
    await click('我的 Bot')
    await page.getByRole('combobox', { name: '项目范围' }).click()
    await page.getByRole('option', { name: /Orbit Web/ }).click()
    await page.getByRole('combobox', { name: '调度方式' }).click()
    await page.getByRole('option', { name: /自动轮询/ }).click()
    const box = page.getByRole('textbox', { name: '向小汐发送消息' })
    await box.fill(targets.join('\n'))
    await box.press('Enter')
    await click('确认分发 5 项')
    await page.locator('.relay-row').last().waitFor()
    await box.fill(draft)
    await box.press('Shift+ArrowLeft')
    await box.press('Shift+ArrowLeft')
    const selection = () =>
      box.evaluate((el) => [el.value, el.selectionStart, el.selectionEnd, el.selectionDirection])
    const prior = await selection()
    await click('后台任务')
    await capture('overview-running')
    await page.getByRole('button', { name: '仍然派发此项' }).waitFor({ timeout: 30000 })
    await capture('overview-paced')
    await page.getByText('有 5 个决定待处理').waitFor({ timeout: 45000 })
    await idle(page)
    assert.equal(await toggle(page).getAttribute('aria-checked'), 'true')
    const tasks = (await checkpoint(page)).relay.batches[0].items
    assert(tasks.some((t) => t.activity.some((event) => event.label === '暂缓派发')))
    await capture('overview-summary')
    await click('展开全部 5 项任务')
    assert.equal(await page.locator('.overview-item').count(), 5)
    await capture('overview-all')
    await click('收起任务清单')
    await click('查看待处理')
    const selected = page.locator('.inbox-row[aria-pressed=true]')
    await selected.waitFor()
    assert((await selected.innerText()).includes(targets[0]))
    await page.keyboard.press('Escape')
    await page.locator('.overview-priority').waitFor()
    await toggle(page).click()
    await idle(page)
    assert.equal(await toggle(page).getAttribute('aria-checked'), 'false')
    await click('返回对话')
    assert.deepEqual(await selection(), prior)
    await page.locator('.relay-row').first().getByRole('button').click()
    await click('批准在原会话修复')
    await page.locator('article .permission').waitFor()
    await click('仅允许本次')
    await page.locator('.thread-title .completed').waitFor()
    await click('我的 Bot')
    await click('后台任务')
    await page.getByText('有 4 个决定待处理').waitFor()
    await idle(page)
    previous = await checkpoint(page)
    await click('活动记录')
    const recent = page.getByRole('region', { name: '最近的活动' })
    await recent
      .getByText(/测试通过/)
      .first()
      .waitFor()
    await recent
      .getByText(/验证待授权/)
      .first()
      .waitFor()
    await capture('overview-events')
    await page.setViewportSize({ width: 1000, height: 600 })
    await capture('overview-compact')
    await page.keyboard.press('Escape')
    await recent.waitFor({ state: 'hidden' })
    assert.deepEqual(await checkpoint(page), previous)
  })
  await run(async (page, click, capture) => {
    await page.setViewportSize(size)
    await click('我的 Bot')
    await click('后台任务')
    await page.getByText('有 4 个决定待处理').waitFor()
    assert.equal(await toggle(page).getAttribute('aria-checked'), 'false')
    await click('活动记录')
    await page
      .getByRole('region', { name: '最近的活动' })
      .getByText(/测试通过/)
      .first()
      .waitFor()
    assert.deepEqual(await checkpoint(page), previous)
    await capture('overview-restored')
  })
}
