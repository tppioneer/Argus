import assert from 'node:assert/strict'

// Ordinary workbench routes consume saved project preferences. Explicit
// walkthroughs retain their preselected working mode.
export const ids = ['07G', '09A']

export default async function run({ page, open, shot }) {
  const f = page.frameLocator('iframe').first()
  const button = (root, name) => root.getByRole('button', { name, exact: true })
  const settings = f.getByRole('dialog', { name: '设置', exact: true })
  const select = (name, label) => settings.getByLabel(name, { exact: true }).selectOption({ label })
  await open('argus-thread.html#options')
  await button(settings, '项目与会话').click()
  await select('默认工作模式', '团队协作')
  await select('导入的历史会话', '默认展开')
  await button(settings, '完成').click()
  await open('argus-history.html#project')
  const expanded = page.getByLabel('展开或折叠历史 Orbit Web', { exact: true })
  await expanded.waitFor()
  assert.equal(await expanded.getAttribute('aria-expanded'), 'true')
  assert.equal(await page.locator('.past .sub').count(), 3)
  assert.equal(await page.locator('.row').count(), 5)
  await shot('07G')
  await button(page.locator('.hero'), '新建会话').click()
  const selected = page.locator('.sm-tabs [aria-checked=true]')
  assert.equal(await selected.innerText(), '团队协作')
  await open('argus-modes.html#compare-new')
  assert.equal(await selected.innerText(), '并行对比')

  await open('argus-thread.html#options')
  await button(settings, '项目与会话').click()
  await select('默认工作模式', '单个 Agent')
  await select('导入的历史会话', '默认折叠')
  await button(settings, 'Agent 与模型').click()
  for (const name of ['Codex', 'ZCode', 'DeepSeek Harness']) {
    await button(settings, '管理 ' + name).click()
    await button(settings, '断开接入').click()
    await button(settings, '确认断开').click()
  }
  await button(settings, '完成').click()
  const project = f.locator('.winProject').first()
  await project.hover()
  await button(project, 'Orbit Web 项目菜单').click()
  await f.getByRole('menuitem', { name: '新建会话', exact: true }).click()
  const input = page.getByLabel('任务', { exact: true })
  await input.fill('帮我检查 GitHub 登录回调。')
  assert.equal(await selected.innerText(), '单个 Agent')
  assert.ok(await button(page.locator('.dr-input'), '接入 Agent').isVisible())
  assert.ok(await page.locator('.dr-send').isDisabled())
  await input.press('Enter')
  assert.equal(await page.locator('.sm-dialog').count(), 0)
  await shot('09A')
}
