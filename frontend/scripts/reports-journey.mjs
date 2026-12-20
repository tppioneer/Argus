import assert from 'node:assert/strict'
import { checkpoint, checkBotReport } from './desktop-journey.mjs'

export async function reportsJourney(run) {
  let previous, summary
  const idle = (page) => page.locator('.window[aria-busy=false]').waitFor()
  const markdown = (page) => page.locator('dialog[aria-label="results.md"] pre')
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1340, height: 836 })
    if (!(await page.locator('.scan').isVisible())) await click('重新检测')
    await page.locator('.agent-card').waitFor()
    await click('连接 Codex')
    await page.getByText('初始化完成，已接入 1 个 Agent').waitFor()
    await click('打开本地项目')
    for (const [project, title] of [
      ['orbit-web', '登录回调后账号关联不正确'],
      ['nova-api', '取消登录后仍显示旧用户名'],
    ]) {
      if (project === 'nova-api') await click('添加项目')
      const path = 'D:\\Projects\\' + project
      await page.getByRole('dialog').getByText(path, { exact: true }).click()
      await page.locator('.project-page header .primary').click()
      const box = page.getByRole('textbox', { name: '任务草稿' })
      await box.fill(title)
      await box.press('Enter')
      await page.getByRole('radio').first().check()
      await click('确认选择')
      await page.locator('.thread-title .completed').waitFor()
      await click('生成分析报告')
      await page.locator('article .review').waitFor()
      await page.locator('.window[aria-busy=false]').waitFor()
    }
    const start = await checkpoint(page)
    const originals = start.sessions.map((s) => s.reports.at(-1))
    await click('我的 Bot')
    await click('从会话添加')
    await click('全选')
    const picker = page.locator('.relay-picker')
    assert.equal(await picker.locator('input:checked').count(), 2)
    await capture('bot-reports-picker')
    await picker.getByRole('button').first().click()
    await checkBotReport(page, originals[0])
    await page.keyboard.press('Escape')
    await page.locator('.bot-original').waitFor({ state: 'hidden' })
    assert.equal(await picker.locator('input:checked').count(), 2)
    await click('添加 2 份报告')
    const draft = page.getByRole('textbox', { name: '向小汐发送消息' })
    assert.equal(await draft.inputValue(), originals.map((r) => r.path).join('\n'))
    await draft.press('Enter')
    await click('查看原文 · 2')
    await checkBotReport(page, originals[0])
    await click('下一份报告')
    await checkBotReport(page, originals[1])
    await click('完成')
    await capture('bot-reports-review')
    assert.deepEqual(await checkpoint(page), start)
    await click('确认分发 2 项')
    await page.locator('.relay-row').last().waitFor()
    await page.locator('.window[aria-busy=false]').waitFor()
    const sent = await checkpoint(page)
    assert.deepEqual(sent.sessions, start.sessions)
    assert.deepEqual(
      sent.relay.batches[0].items.map((t) => [t.sessionId, t.reportId]),
      originals.map((r) => [r.sessionId, r.id]),
    )
    await capture('bot-reports-linked')
    const rows = page.locator('.relay-row')
    for (let index = 0; index < 2; index++) {
      await rows.nth(index).getByRole('button', { name: '查看方案' }).click()
      await click('批准在原会话修复')
      await page.locator('article .permission').waitFor()
      await click('仅允许本次')
      await page.locator('.thread-title .completed').waitFor()
      await click('我的 Bot')
      await rows.nth(index).getByText('测试通过', { exact: true }).waitFor()
      await idle(page)
      if (!index) {
        await click('查看全部结果')
        const pending = await markdown(page).textContent()
        assert(pending.includes('待确认'))
        assert.equal(pending.split(' · 修复 ').length, 2)
        await capture('bot-results-partial')
        await page.keyboard.press('Escape')
      }
    }
    const note = '下一批先分析登录过期'
    await draft.fill(note)
    previous = await checkpoint(page)
    const outcomes = originals.map((r) =>
      previous.sessions.find((s) => s.id === r.sessionId).outcomes.find((o) => o.reportId === r.id),
    )
    await rows.first().getByRole('button', { name: '查看结果' }).click()
    const detail = page.locator('.batch-outcome')
    assert.deepEqual(
      await detail.locator('li').allTextContents(),
      outcomes[0].changes.map((c) => c.path),
    )
    assert((await detail.innerText()).includes(outcomes[0].verification.output))
    await capture('bot-results-detail')
    await detail.getByRole('button').first().click()
    await checkBotReport(page, originals[0])
    await click('完成')
    await click('查看全部结果')
    summary = await markdown(page).textContent()
    const sections = summary.split('\n\n')
    assert.equal(sections.length, 2)
    for (const [i, o] of outcomes.entries()) {
      assert(sections[i].includes(originals[i].sessionId))
      assert(sections[i].includes(o.turnId))
      assert(sections[i].includes(o.verification.output))
      assert.deepEqual(
        sections[i].split('\n').filter((line) => line.startsWith('- ')),
        o.changes.map((c) => '- ' + c.path),
      )
    }
    await capture('bot-results-summary')
    await click('完成')
    assert.equal(await draft.inputValue(), note)
    assert.deepEqual(await checkpoint(page), previous)
    await click('打开会话')
    await page.locator('.thread-title .completed').waitFor()
    const original = previous.sessions.find((s) => s.id === originals[0].sessionId)
    assert((await page.locator('.thread-title').innerText()).includes(original.title))
  })
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1000, height: 600 })
    await click('我的 Bot')
    await click('查看全部结果')
    assert.equal(await markdown(page).textContent(), summary)
    const done = page.getByRole('button', { name: '完成', exact: true })
    const rect = await done.boundingBox()
    assert(rect && rect.y + rect.height <= 600)
    await markdown(page).evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    await capture('bot-results-restored')
    await page.keyboard.press('Escape')
    await page.locator('.bot-original').waitFor({ state: 'hidden' })
    assert.deepEqual(await checkpoint(page), previous)
  })
}
