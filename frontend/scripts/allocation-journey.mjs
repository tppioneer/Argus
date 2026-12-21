import assert from 'node:assert/strict'
import { checkpoint } from './desktop-journey.mjs'

export async function reviewAllocation(page, click, capture, agent, expected) {
  const box = page.getByRole('textbox', { name: '任务草稿' })
  const draft = '检查登录超时后无法重新登录的问题，并补充回归测试。'
  await box.fill(draft)
  await box.press('Control+End')
  await box.press('Shift+ArrowLeft')
  const cursor = () =>
    box.evaluate((el) => [el.selectionStart, el.selectionEnd, el.selectionDirection])
  const selected = await cursor()
  const before = await checkpoint(page)
  await box.press('Enter')
  const dialog = page.getByRole('dialog', { name: '单个 Agent · 任务预览' })
  await dialog.waitFor()
  assert.equal(await dialog.locator('.allocation-task').innerText(), draft)
  assert.equal(await dialog.locator('.allocation-model small').innerText(), expected)
  await capture('allocation-preview')
  await click('返回编辑')
  assert.equal(await box.inputValue(), draft)
  await page.locator('textarea[aria-label=任务草稿]:focus').waitFor()
  assert.deepEqual(await cursor(), selected)
  assert.deepEqual(await checkpoint(page), before)
  await box.press('Enter')
  await click('模拟分配')
  await page.locator('.thread-title .running').waitFor()
  await click('模型占用')
  await page.getByText('占用 1 个会话', { exact: true }).waitFor()
  const active = (await checkpoint(page)).sessions[0]
  assert.equal(active.agentId, agent)
  assert.equal(active.modelId, expected)
  assert.equal(active.automatic, true)
  await capture('allocation-running')
  await click('结束会话')
  await page.getByText('已释放', { exact: true }).waitFor()
  const stopped = await checkpoint(page)
  assert.equal(stopped.sessions[0].id, active.id)
  assert.equal(stopped.sessions[0].status, 'stopped')
  assert.equal(stopped.sessions[0].messages[0].text, draft)
  await capture('allocation-released')
  await click('返回')
  await click('新建会话')
  await box.waitFor()
  const next = await page.locator('.draft footer b').innerText()
  await page.getByRole('combobox', { name: '固定模型' }).click()
  await capture('allocation-next')
  await page.keyboard.press('Escape')
  return next
}

export async function allocationJourney(run) {
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1340, height: 836 })
    if (!(await page.locator('.scan').isVisible())) await click('重新检测')
    await page.locator('.agent-card').waitFor()
    await click('连接 Codex')
    await page.getByText('初始化完成，已接入 1 个 Agent').waitFor()
    await click('打开本地项目')
    await page.getByRole('dialog').getByText('D:\\Projects\\orbit-web', { exact: true }).click()
    await page.locator('.project-page header .primary').click()
    await page.getByRole('combobox', { name: '固定模型' }).click()
    await page.getByRole('option', { name: /自动轮询/ }).click()
    await page.locator('.window[aria-busy=false]').waitFor()
    assert.equal(await reviewAllocation(page, click, capture, 'codex', 'GPT-5.4'), 'GPT-5.3-Codex')
  })
}
