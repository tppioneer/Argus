import assert from 'node:assert/strict'

export const ids = [
  'H02',
  'H02A',
  'H02B',
  'H02C',
  'H02D',
  'H02E',
  'H02F',
  'H02G',
  'H02H',
  'H02I',
  'H02J',
]

export default async function run({ page, open, shot }) {
  const f = page.frameLocator('iframe')
  const btn = (name) => f.getByRole('button', { name, exact: true })
  const click = (name) => btn(name).click()
  const config = f.getByRole('dialog', { name: '提交代码' })
  const target = config.getByRole('combobox', { name: '目标分支' })
  const sync = config.getByRole('switch', { name: '提交前同步目标分支' })
  const tip = f.locator('.qa-publish-tip')
  const receipt = f.locator('.qa-receipt')
  const hoverSubmit = async () => {
    await btn('快捷操作').hover()
    await f.locator('.qa-wheel').waitFor()
    await f.locator('.qa-wheel > button:last-of-type').hover()
    await tip.waitFor()
  }
  await open('argus-thread.html#publish')
  await btn('快捷操作').waitFor()
  await shot('H02')
  await hoverSubmit()
  assert.match(await tip.innerText(), /Ctrl/)
  await shot('H02A', { hover: true })
  await click('提交代码')
  await config.waitFor()
  assert.equal(await sync.isChecked(), false)
  assert.equal(await target.inputValue(), 'feature/auth')
  await shot('H02B')
  await click('git mr')
  await click('选择目标分支')
  const develop = f.getByRole('option', { name: 'develop', exact: true })
  await develop.waitFor()
  await shot('H02C')
  await develop.click()
  await sync.click()
  assert.ok(await sync.isChecked())
  await shot('H02D')
  await click('预览提示词')
  const preview = await config.locator('.qa-prompt-text').innerText()
  assert.match(preview, /git fetch.*origin\/develop.*rebase/)
  assert.doesNotMatch(preview, /login-form|auth\.ts|\.env\.example|个文件/)
  await shot('H02E')
  await click('仅保存配置')
  await f.locator('.toast').waitFor({ state: 'hidden' })
  assert.equal(await receipt.count(), 0)
  await hoverSubmit()
  assert.match(await tip.innerText(), /rebase/)
  await shot('H02F', { hover: true })
  await click('提交并创建 MR')
  await receipt.waitFor()
  assert.match(await receipt.innerText(), /保留在工作区/)
  await shot('H02G')
  await btn('快捷操作').click({ modifiers: ['Control'] })
  await click('git push')
  await target.fill('review/github-login')
  await sync.click()
  assert.equal(await sync.isChecked(), false)
  await shot('H02H')
  await click('保存并发送')
  await receipt.nth(1).waitFor()
  const push = await f.locator('.qa-prompt').nth(1).innerText()
  assert.match(push, /git push.*origin\/review\/github-login/)
  assert.doesNotMatch(push, /rebase/)
  await shot('H02I')
  await open('argus-thread.html#handoff')
  await btn('快捷操作').click({ modifiers: ['Control'] })
  await config.waitFor()
  assert.ok(await btn('保存并发送').isDisabled())
  assert.equal(await target.inputValue(), 'review/github-login')
  await shot('H02J')
}
