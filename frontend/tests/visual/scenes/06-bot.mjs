import assert from 'node:assert/strict'

// 创建助手、高级选项、编辑示例、项目与子 Agent 选择、缺失项目追问。
export const ids = ['35', '36', '37', '38', '40', '41', '42', '43', '54']

export default async function run({ page, open, shot }) {
  const el = (selector) => page.locator(selector),
    click = (selector) => el(selector).click()
  await open('argus-bot.html')
  const labelled = (title) => click('[aria-label="' + title + '"]')
  const pick = (kind, title) => click('.qb-' + kind + ' .qb-option[aria-label="' + title + '"]')
  const send = () => click('.rl-compose .bs-send')

  await labelled('切换 Bot')
  await click('.qb-add')
  await page.getByLabel('Bot 名称', { exact: true }).fill('巡检助手')
  await el('.qb-hosts button').filter({ hasText: 'Claude Code' }).click()
  await shot('35')
  await click('.qb-disclosure')
  assert.equal(await el('.qb-tools button[aria-pressed="true"]').count(), 0)
  await shot('36')
  await el('.qb-segment button').last().click()
  assert.equal(await el('.qb-tools button[aria-pressed="true"]').count(), 0)
  await shot('37')
  await click('.qb-create-button')
  await el('.bs-start').waitFor()
  await labelled('切换 Bot')
  await shot('38')
  await pick('switch', '小汐')
  await labelled('编辑示例')
  await shot('40')
  await labelled('编辑按标题分析')
  await el('dialog[open]').waitFor()
  await shot('41')
  await click('.be-cancel')
  await labelled('完成编辑')
  await labelled('选择项目')
  await shot('42')
  await page.keyboard.press('Escape')
  await el('.be-pick').nth(1).click()
  await labelled('选择子 Agent')
  await shot('43')
  await page.keyboard.press('Escape')
  await send()
  assert.equal(await el('.rl-analysis').count(), 2)
  await click('.bs-new')
  await el('.rl-compose textarea').fill(
    '按标题分析以下问题，先给方案\n1. 导出 CSV 时列顺序错误\n2. 小屏幕下表头遮挡第一行',
  )
  await send()
  await el('.rl-question').waitFor()
  assert.equal(await el('.rl-line .rl-analysis').count(), 1)
  await shot('54')
}
