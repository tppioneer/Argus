import assert from 'node:assert/strict'
import { checkpoint } from './desktop-journey.mjs'
import { openAutoDraft } from './allocation-journey.mjs'

export async function handoffJourney(run) {
  let after
  const sourceTask = '检查同邮箱登录回调'
  const note = '先补充取消授权后重试的测试。'
  const targetDraft = '保留在 Codex 的草稿'
  const sourceDraft = '保留在 OpenCode 的草稿'
  await run(async (page, click, capture) => {
    await openAutoDraft(page, click)
    await click('设置')
    await page.getByRole('button', { name: /Agent 与模型/ }).click()
    await click('接入 OpenCode')
    await page
      .getByRole('dialog', { name: '设置', exact: true })
      .getByRole('button', { name: '完成', exact: true })
      .click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    const box = page.getByRole('textbox', { name: '任务草稿' })
    await box.fill(sourceTask)
    await box.press('Enter')
    await click('模拟分配')
    await page.locator('article').getByRole('radio').last().press('Space')
    await click('确认选择')
    const completed = page.locator('.thread-title .completed')
    await completed.waitFor()
    const editor = page.getByRole('textbox', { name: '消息草稿' })
    await editor.fill(targetDraft)
    const codex = (await checkpoint(page)).sessions[0]
    await click('会话操作')
    await click('切换 Agent')
    await page.locator('.handoff-summary .agreed').filter({ hasText: '创建独立账号' }).waitFor()
    await capture('switch-new')
    await click('交给 OpenCode 继续')
    const card = page.locator('article .handoff-card')
    await card.waitFor()
    await completed.waitFor()
    const openCode = (await checkpoint(page)).sessions[0]
    assert.equal(openCode.handoff.choice, 'split')
    assert.equal(await editor.inputValue(), '')
    await editor.fill(sourceDraft)
    await click('会话操作')
    await click('切换 Agent')
    await click('已有会话')
    await page.locator('button.handoff-option').filter({ hasText: sourceTask }).click()
    await page.getByRole('textbox', { name: '交接备注' }).fill(note)
    await capture('switch-existing')
    await click('交给 Codex 继续')
    await card.locator('.handoff-comment').filter({ hasText: note }).waitFor()
    await completed.waitFor()
    assert.equal(await editor.inputValue(), targetDraft)
    after = await checkpoint(page)
    assert.equal(after.sessions.length, 2)
    const target = after.sessions[0]
    assert.equal(target.id, codex.id)
    assert.equal(target.threadId, codex.threadId)
    assert.equal(target.handoff.from, openCode.id)
    assert.deepEqual(target.messages.slice(0, codex.messages.length), codex.messages)
    assert.deepEqual(
      after.sessions.find((s) => s.id === openCode.id),
      openCode,
    )
    await capture('switch-received')
    await click('原会话 ↗')
    const past = page.getByRole('region', { name: '原会话只读记录' })
    await past.waitFor()
    assert.equal(await past.locator('textarea').count(), 0)
    await capture('origin-conversation')
    await click('前往接手会话')
    assert.equal(await editor.inputValue(), targetDraft)
    assert.deepEqual(await checkpoint(page), after)
    await page.locator('aside button.thread').filter({ hasText: sourceTask }).last().click()
    await page.locator('.window[aria-busy=false]').waitFor()
    assert.equal(await editor.inputValue(), sourceDraft)
    await page.locator('aside button.thread').filter({ hasText: sourceTask }).first().click()
    await page.locator('.window[aria-busy=false]').waitFor()
    assert.equal(await editor.inputValue(), targetDraft)
  })
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1000, height: 600 })
    await page.locator('article .handoff-comment').filter({ hasText: note }).waitFor()
    assert.deepEqual(await checkpoint(page), after)
    await capture('switch-reopened')
    await click('生成分析报告')
    await page.locator('article .review').waitFor()
    const target = (await checkpoint(page)).sessions[0]
    assert.equal(target.pending.kind, 'proposal')
    assert.match(target.reports.at(-1).markdown, /创建独立账号/)
    assert.equal(target.changes.length, 0)
  })
}
