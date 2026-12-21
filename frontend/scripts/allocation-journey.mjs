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

export async function openAutoDraft(page, click) {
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
}

export async function allocationJourney(run) {
  await run(async (page, click, capture) => {
    await openAutoDraft(page, click)
    assert.equal(await reviewAllocation(page, click, capture, 'codex', 'GPT-5.4'), 'GPT-5.3-Codex')
  })
}

export async function worktreeJourney(run) {
  let pending, parallel
  await run(async (page, click, capture) => {
    await openAutoDraft(page, click)
    const project = (await checkpoint(page)).projects[0]
    const box = page.getByRole('textbox', { name: '任务草稿' })
    const isolate = page.getByRole('checkbox', { name: '使用独立工作区', exact: true })
    await box.fill('检查登录超时后重新登录的流程')
    await box.press('Enter')
    await isolate.check()
    await click('返回编辑')
    await box.press('Enter')
    assert(await isolate.isChecked())
    await capture('worktree-preview')
    assert.equal((await checkpoint(page)).sessions.length, 0)
    await click('模拟分配')
    await page.locator('.thread-title .allocation-link').waitFor()
    const first = (await checkpoint(page)).sessions[0]
    await click('新建会话')
    await box.fill('检查同邮箱账号的关联逻辑')
    await box.press('Enter')
    await isolate.waitFor()
    assert.equal(await isolate.isChecked(), false)
    await isolate.check()
    await click('模拟分配')
    await click('模型占用')
    const second = (await checkpoint(page)).sessions[0]
    assert.notEqual(first.modelId, second.modelId)
    assert.notEqual(first.workspace.path, second.workspace.path)
    assert.notEqual(first.workspace.branch, second.workspace.branch)
    assert.equal(first.workspace.baseRevision, project.baseRevision)
    assert.equal(second.workspace.baseRevision, project.baseRevision)
    assert.equal(await page.locator('.allocation-path code').innerText(), second.workspace.path)
    await capture('worktree-branch')
    await click('返回')
    await page.locator('article').getByRole('radio').first().press('Space')
    await click('确认选择')
    await click('生成分析报告')
    await page.locator('.review-meta').filter({ hasText: second.workspace.branch }).waitFor()
    await click('批准在原会话修复')
    await page.locator('article .permission').waitFor()
    const after = await checkpoint(page)
    pending = after.sessions.find((s) => s.id === second.id)
    parallel = after.sessions.find((s) => s.id === first.id)
    assert.deepEqual(after.projects[0], project)
    assert.deepEqual(parallel.workspace, first.workspace)
    assert.equal(parallel.pending.kind, 'question')
    assert.notEqual(pending.workspace.baseRevision, project.baseRevision)
    assert.equal(pending.pending.cwd, second.workspace.path)
    await capture('worktree-permission')
  })
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1000, height: 600 })
    await page.locator('article .permission').waitFor()
    const reopened = await checkpoint(page)
    assert.deepEqual(
      reopened.sessions.find((s) => s.id === parallel.id),
      parallel,
    )
    assert.deepEqual(
      reopened.sessions.find((s) => s.id === pending.id),
      pending,
    )
    await page.locator('.command-body').getByText(pending.workspace.path, { exact: true }).waitFor()
    await click('模型占用')
    assert.equal(await page.locator('.allocation-path code').innerText(), pending.workspace.path)
    assert.equal(await page.locator('.allocation-task').innerText(), pending.title)
    await capture('worktree-restored')
    await click('返回')
    await click('仅允许本次')
    await page.locator('.thread-title .completed').waitFor()
    const done = await checkpoint(page)
    assert.equal(done.sessions.find((s) => s.id === pending.id).verification.status, 'passed')
    assert.deepEqual(
      done.sessions.find((s) => s.id === parallel.id),
      parallel,
    )
    await click('设置')
    await page.getByRole('button', { name: /Agent 与模型/ }).click()
    await click('接入 OpenCode')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await click('会话操作')
    await click('切换 Agent')
    await page.locator('.handoff-warning').waitFor()
    await capture('switch-isolated')
    await click('交给 OpenCode 继续')
    await page.locator('article .handoff-card').waitFor()
    const delivered = await checkpoint(page)
    const fresh = delivered.sessions[0]
    assert.equal(fresh.agentId, 'opencode')
    assert.equal(fresh.workspace.branch, 'argus/' + fresh.id)
    assert.notEqual(fresh.workspace.path, pending.workspace.path)
    assert.equal(fresh.messages[0].transfer.path, fresh.workspace.path)
    assert.deepEqual(
      delivered.sessions.find((s) => s.id === pending.id),
      done.sessions.find((s) => s.id === pending.id),
    )
    await capture('switch-isolated-card')
  })
}
