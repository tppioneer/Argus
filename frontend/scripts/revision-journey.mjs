import assert from 'node:assert/strict'
import { checkpoint } from './desktop-journey.mjs'

export async function revisionJourney(run) {
  const size = { width: 1340, height: 836 }
  const idle = (page) => page.locator('.window[aria-busy=false]').waitFor()
  const note = '只改登录逻辑和页面。\n保留原有检查脚本。'
  const bot = (page) => page.getByRole('textbox', { name: '向小汐发送消息' })
  const revised = (page) => page.getByRole('button', { name: '核对新版方案' })
  const approve = (page) => page.getByRole('button', { name: '批准在原会话修复' })
  const inbox = async (page) => {
    await page.locator('nav button').filter({ hasText: '待处理' }).click()
    await page.locator('.inbox-view .review').waitFor()
  }
  let prior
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
    await bot(page).fill('登录回调后账号关联不正确')
    await bot(page).press('Enter')
    await click('确认分发 1 项')
    await page.locator('.relay-row').getByText('待确认').waitFor()
    const draft = '汇总时附带复测建议'
    await bot(page).fill(draft)
    const first = (await checkpoint(page)).sessions[0]
    await inbox(page)
    await capture('revision-plan')
    await click('补充要求，调整方案')
    const field = page.getByRole('textbox', { name: '方案补充要求' })
    await field.fill(note.split('\n')[0])
    await field.press('Shift+Enter')
    await field.pressSequentially(note.split('\n')[1])
    assert.equal(await field.inputValue(), note)
    await capture('revision-edit')
    await field.press('Enter')
    await revised(page).waitFor()
    await idle(page)
    assert(await approve(page).isDisabled())
    prior = await checkpoint(page)
    const session = prior.sessions[0]
    assert.equal(session.id, first.id)
    assert.equal(session.threadId, first.threadId)
    assert.equal(session.turnId, first.turnId)
    assert.deepEqual(session.reports[0], first.reports[0])
    assert.equal(session.reports[1].replaces.note, note)
    assert.equal(session.pending.reportVersion, 2)
    assert.equal(session.changes.length, 0)
    assert.equal(prior.relay.batches[0].items[0].reportId, session.reports[1].id)
    const action = await approve(page).boundingBox()
    assert(action && action.y + action.height <= size.height)
    await capture('revision-replaced')
    await page.keyboard.press('Escape')
    assert.equal(await bot(page).inputValue(), draft)
    await page
      .locator('.relay-row')
      .getByText(/方案 v2/)
      .waitFor()
    await capture('revision-bot')
  })
  await run(async (page, click, capture) => {
    await page.setViewportSize(size)
    await inbox(page)
    assert.deepEqual(await checkpoint(page), prior)
    await click('核对新版方案')
    assert.equal(await page.locator('.inbox-view .review dd code').count(), 2)
    assert(await approve(page).isEnabled())
    assert.deepEqual(await checkpoint(page), prior)
    await capture('revision-scope')
    await click('批准在原会话修复')
    await page.locator('.inbox-view .permission').waitFor()
    const work = (await checkpoint(page)).sessions[0]
    assert.equal(work.pending.kind, 'command')
    assert.equal(work.changes.length, 2)
    await capture('revision-permission')
    await click('仅允许本次')
    await page
      .locator('.inbox-detail .inbox-recap')
      .getByText(/已允许单次验证/)
      .waitFor()
    await idle(page)
    await capture('revision-recap')
    await click('回到原来的位置')
    await click('我的 Bot')
    await page.locator('.relay-row').getByText('测试通过', { exact: true }).waitFor()
    const result = await checkpoint(page)
    assert.equal(result.sessions.length, 1)
    assert.equal(result.sessions[0].outcomes[0].reportVersion, 2)
    assert.deepEqual(
      result.sessions[0].messages.filter((m) => m.decision).map((m) => m.decision.value),
      ['revise', 'approve', 'allowOnce'],
    )
    await capture('revision-result')
    await click('后台任务')
    await click('活动记录')
    await page
      .getByText(/方案 v2 待确认/)
      .first()
      .waitFor()
    await capture('revision-activity')
  })
}
