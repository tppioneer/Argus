import { checkSessionMenu } from './session-menu-journey.mjs'
import { checkCatalog } from './catalog-journey.mjs'
import { checkSettings } from './settings-journey.mjs'
import assert from 'node:assert/strict'
import { checkpoint } from './desktop-journey.mjs'

// Exercise the same session from the list and the tree, then reopen it.
export async function historyPreview(run) {
  const text = '继续确认如何恢复之前的页面'
  let saved
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1340, height: 836 })
    if (!(await page.locator('.scan').isVisible())) await click('重新检测')
    await page.locator('.agent-card').waitFor()
    await click('连接 Codex')
    await page.getByText('初始化完成，已接入 1 个 Agent').waitFor()
    await click('打开本地项目')
    await page.getByRole('dialog').getByText('D:\\Projects\\orbit-web', { exact: true }).click()
    await page.locator('.project-page').waitFor()
    await click('设置')
    await page.getByRole('button', { name: /Agent 与模型/ }).click()
    await page.locator('.library-settings input').check()
    await click('接入 OpenCode')
    await page
      .getByRole('dialog', { name: '设置', exact: true })
      .getByRole('button', { name: '完成', exact: true })
      .click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page.locator('.category button').last().click()
    const original = (await checkpoint(page)).sessions
    const source = original.find((s) => s.agentId === 'codex')
    const other = original.find((s) => s.agentId === 'opencode')
    assert.equal(source.title, other.title)
    await page.locator('.session-row').filter({ hasText: 'Codex' }).click()
    const input = page.getByRole('textbox', { name: '历史会话草稿' })
    await input.waitFor()
    assert.equal(await page.locator('.crumbs b').innerText(), '历史会话')
    const bounds = await page.locator('.history-drawer').boundingBox()
    assert(bounds && Math.abs(bounds.x + bounds.width - 1340) < 1 && bounds.y === 46)
    await capture('history-drawer')
    await input.fill(text)
    await input.press('Escape')
    await input.waitFor({ state: 'hidden' })
    assert.deepEqual((await checkpoint(page)).sessions, original)
    await page.setViewportSize({ width: 1000, height: 600 })
    await page.locator('.past-tree summary').click()
    await page.locator('.past-tree button[title="Codex"]').click()
    assert.equal(await input.inputValue(), text)
    const send = await page.getByRole('button', { name: '发送并移入项目' }).boundingBox()
    assert(send && send.y + send.height <= 600 && send.x + send.width <= 1000)
    await capture('history-drawer-compact')
    await input.press('Enter')
    await page.locator('article .question').waitFor()
    await page.locator('.window[aria-busy=false]').waitFor()
    saved = await checkpoint(page)
    assert.equal(saved.sessions.length, original.length)
    assert.deepEqual(
      saved.sessions.find((s) => s.id === other.id),
      other,
    )
    const target = saved.sessions.find((s) => s.id === source.id)
    assert.equal(target.history, false)
    assert.equal(target.threadId, source.threadId)
    assert.equal(target.agentId, source.agentId)
    assert.deepEqual(target.messages.slice(0, source.messages.length), source.messages)
    const extra = target.messages.slice(source.messages.length).filter((m) => m.role === 'user')
    assert.deepEqual(
      extra.map((m) => m.text),
      [text],
    )
    await capture('history-resumed')
  })
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1340, height: 836 })
    await page.locator('article .question').waitFor()
    assert.deepEqual(await checkpoint(page), saved)
    await capture('history-resumed-reopened')
  })
  await checkSettings(run)
  await checkCatalog(run)
  await checkSessionMenu(run)
}
