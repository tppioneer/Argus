import assert from 'node:assert/strict'

// Follow a normal business decision through handoff, beyond the quota demo.
export const ids = ['H01G', 'H01H']

export default async function run({ page, open, shot }) {
  await open('argus-thread.html')
  const f = page.frameLocator('iframe')
  const btn = (name) => f.getByRole('button', { name, exact: true })
  const click = (name) => btn(name).click()
  const choice = '创建独立账号'
  await f.getByRole('radio', { name: choice, exact: true }).click()
  await click('确认选择')
  await click('快捷操作')
  await click('切换 Agent')
  await click('交给 DeepSeek Harness 继续')
  const summary = f.locator('.qa-summary')
  assert.match(await summary.innerText(), /已确认.*创建独立账号/)
  assert.match(await summary.innerText(), /待完成.*原账号数据保持独立/)
  await shot('H01G')

  await click('切换并继续')
  await f.locator('.qa-diff-link').waitFor()
  const receipt = await f.locator('.qa-received').innerText()
  assert.match(receipt, /Codex[\s\S]+DeepSeek Harness/)
  assert.match(receipt, /已确认.*创建独立账号/)
  assert.match(receipt, /待完成.*原账号数据保持独立/)
  await click('原会话')
  await f.getByRole('button', { name: /已修改 3 个文件/ }).click()
  await click('查看变更 · login-form.tsx')
  const panel = f.locator('.changes-shell')
  await panel.locator('.changes-snapshot').waitFor()
  assert.equal(await panel.locator('.changes-qty').innerText(), '3')
  assert.equal(
    await panel.locator('.changes-heading[aria-expanded=true] strong').first().innerText(),
    'login-form.tsx',
  )
  assert.equal(await panel.locator('.changes-actions,.th-seen').count(), 0)
  assert.ok(await f.locator('.composer textarea').evaluate((el) => el.readOnly))
  await shot('H01H')
  await click('查看变更 · auth.ts')
  await panel
    .locator('.changes-heading[aria-expanded=true]')
    .filter({ hasText: 'auth.ts' })
    .waitFor()
  await click('前往接手会话')
  await click('查看 3 个文件的变更')
  await panel.locator('.th-seen').first().waitFor()
  assert.equal(await panel.locator('.changes-actions').count(), 0)
}
