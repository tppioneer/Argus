import assert from 'node:assert/strict'
import { checkpoint, checkBotReport } from './desktop-journey.mjs'

export async function reportsJourney(run) {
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
  })
}
