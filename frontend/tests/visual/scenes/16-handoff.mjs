import assert from 'node:assert/strict'

export const ids = ['H01', 'H01A', 'H01B', 'H01C', 'H01D', 'H01E', 'H01F']

export default async function run({ page, open, shot }) {
  const frame = page.frameLocator('iframe')
  const button = (name) => frame.getByRole('button', { name, exact: true })
  const wheel = frame.locator('.qa-wheel')
  const hoverSwitch = async () => {
    await button('快捷操作').hover()
    await wheel.waitFor()
    await button('切换 Agent').hover()
    assert.equal(await frame.locator('.qa-publish-tip').isVisible(), false)
  }

  await open('argus-thread.html#handoff')
  await frame.getByText('Codex 套餐额度已用尽', { exact: true }).waitFor()
  assert.equal(await button('快捷操作').getAttribute('aria-expanded'), 'false')
  await shot('H01')
  const input = frame.locator('.composer')
  const bounds = await input.boundingBox()
  await hoverSwitch()
  assert.deepEqual(await input.boundingBox(), bounds)
  await shot('H01A', { hover: true })

  await button('切换 Agent').click()
  await button('交给 DeepSeek Harness 继续').click()
  assert.equal(await button('新会话').getAttribute('aria-pressed'), 'true')
  await shot('H01B')
  await button('已有会话').click()
  await button('交给 登录回调测试 继续').click()
  const note = '先补取消授权和回调超时的测试，保留现有登录逻辑。'
  const field = frame.getByLabel('交接备注', { exact: true })
  await field.fill(note)
  await field.blur()
  await shot('H01C')

  await button('切换并继续').click()
  await frame.locator('.qa-diff-link').waitFor()
  const card = await frame.locator('.qa-received').innerText()
  assert.match(card, /Codex[\s\S]+DeepSeek Harness[\s\S]+feature\/auth/)
  assert.ok(card.includes(note))
  await shot('H01D')
  await button('原会话').click()
  await button('前往接手会话').waitFor()
  assert.ok(await input.locator('textarea').evaluate((field) => field.readOnly))
  await shot('H01E')

  // 重新打开演示，在有代码侧栏的窄对话区观察菜单与输入区的位置。
  await open('argus-thread.html#handoff')
  await button('login-form.tsx').click()
  const pane = frame.getByRole('complementary', { name: '代码预览' })
  assert.equal(await pane.locator('.sp-lang').innerText(), 'TSX')
  const narrowBounds = await input.boundingBox()
  await hoverSwitch()
  assert.deepEqual(await input.boundingBox(), narrowBounds)
  await shot('H01F', { hover: true })
}
