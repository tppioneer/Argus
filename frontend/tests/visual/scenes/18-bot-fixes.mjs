import assert from 'node:assert/strict'

export const ids = ['51A', '53A', '53B', '67A']

export default async function run({ page, open, shot }) {
  const el = (selector) => page.locator(selector)
  const click = (selector) => el(selector).click()
  const button = (name) => page.getByRole('button', { name, exact: true })
  const bot = 'argus-bot.html'
  await open(bot)
  await el('input[type=file]').setInputFiles({
    name: 'API报告.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# 登录超时后无法重新登录\n## 修改方案\n清除已失效的登录凭据。'),
  })
  await el('.rl-unlinked').filter({ hasText: '新会话' }).waitFor()
  await click('.rl-compose .bs-send')
  await el('.rl-question').waitFor()
  assert.equal(await el('.rl-approve').count(), 0)
  assert.equal(await el('.rl-question button').count(), 1)
  await shot('51A')
  await el('.rl-question button').first().click()
  assert.match(await el('.rl-item').innerText(), /Orbit Web/)
  await click('.bs-new')
  await el('.rl-compose textarea').fill('API报告.md')
  await click('.rl-compose .bs-send')
  assert.match(await el('.rl-compose [role=status]').innerText(), /未关联/)

  // Configure the same OpenCode pool as screen 18, through the actual settings panel.
  await open(bot)
  const menu = () => button('切换 Bot').click()
  await menu()
  assert.equal(await el('.qb-concurrency output').innerText(), '3')
  await button('减少并发任务数').click()
  await button('减少并发任务数').click()
  assert.equal(await el('.qb-concurrency output').innerText(), '1')
  await page.keyboard.press('Escape')
  await page.reload()
  await menu()
  assert.equal(await el('.qb-concurrency output').innerText(), '1')
  await page.keyboard.press('Escape')
  await el('.be-pick').nth(1).click()
  await click('.rl-compose .bs-send')
  const first = el('[data-session="S-1050"]')
  const second = el('[data-session="S-1051"]')
  await second.locator('.rl-item').click()
  assert.match(await first.innerText(), /分析中/)
  assert.match(await second.innerText(), /排队中/)
  await shot('53A')
  await menu()
  assert.ok(await button('增加并发任务数').isDisabled())
  await shot('53B')
  await page.keyboard.press('Escape')
  await click('.rl-board .rl-step')
  assert.match(await first.innerText(), /待确认/)
  assert.match(await second.innerText(), /分析中/)
  await click('.rl-board .rl-step')
  await menu()
  assert.ok(await button('增加并发任务数').isEnabled())
  await button('增加并发任务数').click()
  await button('增加并发任务数').click()
  await page.keyboard.press('Escape')

  await open('argus-space.html#open')
  await click('[aria-label="回收选项"]')
  await click('.rc-menu button:last-child')
  await click('.rc-action>button:first-child')
  assert.match(await el('.rc-cheer h1').textContent(), /已归档 5 个会话/)
  await shot('67A')
  await click('.rc-cheer .primary')
  assert.equal(await el('.rc-history-list button').count(), 5)
  assert.match(await el('.rc-restore').innerText(), /Worktree 已保留/)

  // A File contains only a name. It cannot silently resolve both full paths.
  await open(bot)
  await el('.rl-compose textarea').fill('D:\\A\\x.md\nD:\\B\\x.md')
  await click('.rl-compose .bs-send')
  await el('input[type=file]').setInputFiles({
    name: 'x.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# 登录超时'),
  })
  await el('.rl-unlinked').filter({ hasText: '新会话' }).waitFor()
  assert.equal(await el('.rl-unlinked').filter({ hasText: '未关联' }).count(), 2)
  assert.match(await el('.rl-compose [role=status]').innerText(), /逐一移除/)

  // Disconnect after choosing a worker, before confirming the destination.
  await open(bot)
  await button('选择子 Agent').click()
  await click('.qb-worker .qb-option[aria-label="Codex"]')
  await el('input[type=file]').setInputFiles({
    name: '导出.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# 导出 CSV 时列顺序错误'),
  })
  await el('.rl-unlinked').waitFor()
  await click('.rl-compose .bs-send')
  await el('.rl-question').waitFor()
  await button('设置').click()
  await button('Agent 与模型').click()
  await button('管理 Codex').click()
  await button('断开接入').click()
  await button('确认断开').click()
  await button('完成').click()
  await el('.rl-question button').first().click()
  assert.match(await el('.rl-item').innerText(), /排队中/)
  await el('.rl-compose textarea').fill('小屏幕下表头遮挡第一行')
  await click('.rl-compose .bs-send')
  assert.match(await el('.rl-compose [role=status]').innerText(), /Codex 已断开/)
  assert.equal(await el('.rl-item').count(), 1)
  await button('选择子 Agent').click()
  assert.equal(await el('.qb-worker .qb-option[aria-label="Codex"]').count(), 0)
}
