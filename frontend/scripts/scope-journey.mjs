import assert from 'node:assert/strict'
import { checkpoint } from './desktop-journey.mjs'

const combo = (page, name) => page.getByRole('combobox', { name, exact: true })
export async function scopeJourney(run) {
  const titles = ['登录后跳回空白页', '切换租户后导航失效', '退出后仍显示用户名']
  let before, waiting
  const more = ['导出 CSV 时列顺序错误', '小屏幕下表头遮挡第一行']
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1340, height: 836 })
    if (!(await page.locator('.scan').isVisible())) await click('重新检测')
    await page.locator('.agent-card').waitFor()
    await click('连接 Codex')
    await page.getByText('初始化完成，已接入 1 个 Agent').waitFor()
    await click('打开本地项目')
    await page.getByRole('dialog').getByText('D:\\Projects\\orbit-web', { exact: true }).click()
    await page.locator('.project-page').waitFor()
    await click('添加项目')
    await page.getByRole('dialog').getByText('D:\\Projects\\nova-api', { exact: true }).click()
    await page.locator('.project-page h1').filter({ hasText: 'Nova API' }).waitFor()
    await click('我的 Bot')
    const box = page.getByRole('textbox', { name: '向小汐发送消息' })
    await box.fill(titles.join('\n'))
    await box.press('Enter')
    await page.getByRole('checkbox', { name: titles[2] }).uncheck()
    await combo(page, '批量选择项目').click()
    await page.getByRole('option', { name: /Orbit Web/ }).click()
    assert.match(await combo(page, '第 1 项所属项目').innerText(), /Orbit Web/)
    assert.match(await combo(page, '第 2 项所属项目').innerText(), /Orbit Web/)
    await page.getByText('本次不分发，保留在当前窗口的草稿中').waitFor()
    await capture('scope-picked')
    await page.setViewportSize({ width: 1000, height: 600 })
    await capture('scope-small')
    await click('确认分发 2 项')
    await page.locator('.relay-row').nth(1).waitFor()
    assert.equal(await box.inputValue(), titles[2])
    assert.equal((await checkpoint(page)).relay.batches[0].text, titles.slice(0, 2).join('\n'))
    await capture('scope-draft')
    await box.press('Enter')
    await combo(page, '第 1 项所属项目').click()
    await page.getByRole('option', { name: /Nova API/ }).click()
    await click('确认分发 1 项')
    await page.locator('.relay-row').nth(2).getByText('待确认').waitFor({ timeout: 30000 })
    assert.equal(await box.inputValue(), '')
    before = await checkpoint(page)
    const items = before.relay.batches.flatMap((b) => b.items)
    assert.deepEqual(
      items.map((t) => t.source),
      titles,
    )
    assert.deepEqual(
      items.map((t) => t.projectId),
      ['orbit', 'orbit', 'nova'],
    )
    assert.equal(new Set(items.map((t) => t.sessionId)).size, 3)
    for (const t of items) {
      const child = before.sessions.find((s) => s.id === t.sessionId)
      assert.equal(child.projectId, t.projectId)
      assert.equal(child.pending.kind, 'proposal')
    }
    await page.setViewportSize({ width: 1340, height: 836 })
    await capture('scope-routed')
  })
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1340, height: 836 })
    await click('我的 Bot')
    await page.locator('.relay-row').nth(2).waitFor()
    assert.deepEqual(await checkpoint(page), before)
    await capture('scope-restored')

    const box = page.getByRole('textbox', { name: '向小汐发送消息' })
    await box.fill(more.join('\n'))
    await box.press('Enter')
    await combo(page, '第 2 项所属项目').click()
    await page.getByRole('option', { name: /Orbit Web/ }).click()
    await capture('bot-scope-partial')
    await click('先分发 1 项')
    const batch = page.locator('.relay-list').last()
    await batch.getByText('待选项目', { exact: true }).waitFor()
    await batch.getByText('分析中', { exact: true }).waitFor()
    await capture('bot-scope-question')
    await batch.getByText('待确认', { exact: true }).waitFor({ timeout: 30000 })
    await page.locator('.window[aria-busy=false]').waitFor()
    waiting = await checkpoint(page)
    const items = waiting.relay.batches.at(-1).items
    assert.deepEqual(
      items.map((t) => t.source),
      more,
    )
    assert.deepEqual(
      items.map((t) => t.projectId),
      ['', 'orbit'],
    )
    assert.equal(waiting.sessions.length, before.sessions.length + 1)
    assert.equal(waiting.sessions[0].id, items[1].sessionId)
    assert.equal(waiting.sessions[0].pending.reportId, items[1].reportId)
  })
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1000, height: 600 })
    await click('我的 Bot')
    const choices = page.locator('.project-question')
    await choices.waitFor()
    assert.deepEqual(await checkpoint(page), waiting)
    const draft = '接下来检查导出权限'
    const box = page.getByRole('textbox', { name: '向小汐发送消息' })
    await box.fill(draft)
    await click('后台任务')
    await choices.getByText(more[0]).waitFor()
    await page.getByText('有 4 个决定待处理').waitFor()
    await page.getByText(/另有 1 项待选项目/).waitFor()
    await capture('bot-scope-overview')
    await click('返回对话')
    const project = choices.getByRole('button', { name: 'Nova API' })
    await project.scrollIntoViewIfNeeded()
    await capture('bot-scope-reopened')
    await project.click()
    const batch = page.locator('.relay-list').last()
    await batch
      .locator('.relay-row')
      .first()
      .getByText('待确认', { exact: true })
      .waitFor({ timeout: 30000 })
    await page.locator('.window[aria-busy=false]').waitFor()
    const ready = await checkpoint(page)
    const final = ready.relay.batches.at(-1)
    assert.equal(final.id, waiting.relay.batches.at(-1).id)
    assert.deepEqual(final.items[1], waiting.relay.batches.at(-1).items[1])
    assert.deepEqual(
      final.items.map((t) => t.projectId),
      ['nova', 'orbit'],
    )
    assert.equal(ready.sessions.length, waiting.sessions.length + 1)
    assert.equal(ready.sessions[0].id, final.items[0].sessionId)
    assert.equal(ready.sessions[0].pending.reportId, final.items[0].reportId)
    assert.equal(await box.inputValue(), draft)
    await capture('bot-scope-selected')
  })
}
