import assert from 'node:assert/strict'

// 从待处理进入子会话，补充要求后校验旧版失效、批量导出与报告内容。
export const ids = ['48', '56', '57', '57A', '61']

export default async function run({ page, open, shot }) {
  const el = (selector) => page.locator(selector),
    click = (selector) => el(selector).click()
  await open('argus-bot.html')
  await el('.be-pick').nth(1).click()
  await click('.bs-send')
  await click('.rl-step')
  await click('.navlist button:nth-child(3)')
  await shot('56')
  await click('.request-main .rl-link')
  await el('.rl-feedback textarea').fill('再补一个用例，检查多选状态在翻页后是否保留。')
  await shot('57')
  assert.ok(await el('.rl-approve').isDisabled())
  await click('.rl-feedback .bs-send')
  await click('.rl-step')
  await el('.rl-approval').filter({ hasText: '旧版无法再批准' }).waitFor()
  await shot('57A')
  await click('.rl-back')
  for (const id of [1050, 1051]) {
    await click('[data-session="S-' + id + '"] .rl-item')
    await click('.rl-approve')
  }
  await click('.rl-step')
  await click('.rl-board-footer .rl-link')
  await shot('61')
  await click('.rl-modal .primary')
  await click('.bs-new')
  await el('.be-pick').first().click()
  await click('.bs-send')
  await el('.rl-line .rl-item').first().click()
  await click('.rl-file-link')
  await shot('48')
}
