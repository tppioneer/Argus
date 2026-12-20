import assert from 'node:assert/strict'

// Review an old conversation separately, without a preceding live preview of the same address.
export const ids = ['C14']

export default async function run({ page, open, shot }) {
  await open('argus-thread.html#reply')
  const frame = page.frameLocator('iframe')
  const field = frame.locator('.composer textarea')
  await frame.locator('.rr-art').waitFor()
  await field.fill('演示失效后的链接')
  await field.press('Enter')
  await frame.locator('.lr-stopped').waitFor()
  if (await frame.locator('.th-checkpoint').isVisible())
    await frame.getByRole('button', { name: '稍后再看' }).click()
  await frame.locator('.chat-scroll').evaluate((node) => node.scrollTo(0, node.scrollHeight))
  const last = frame.locator('.conversation .assistant:last-child')
  assert.ok(
    await last.getByRole('button', { name: 'http://127.0.0.1:5173', exact: true }).isDisabled(),
  )
  assert.match(await last.innerText(), /临时文件均已清理/)
  assert.equal(await last.locator('.lr-source').count(), 0)
  await shot('C14')
}
