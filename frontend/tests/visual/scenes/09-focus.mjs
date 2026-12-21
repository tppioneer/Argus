import assert from 'node:assert/strict'

// 8 项并发、专注提醒、范围授权、过时审批、返回审查位置、MR 检视。
export const ids = [
  '62',
  '62A',
  'F01',
  'F02',
  'F03',
  'F04',
  'F05',
  'F06',
  'F07',
  'F08',
  'F09',
  'F10',
  'F11',
  'F12',
  'F13',
]

export default async function run({ page, open, shot }) {
  const el = (selector) => page.locator(selector),
    click = (selector) => el(selector).click()
  await open('argus-focus.html')
  const demo = async (name) => {
    await click('.demo')
    await page.getByText(name, { exact: true }).first().click()
  }
  const reset = () => demo('重置全部演示')
  const ta = '.composer-a textarea',
    choice = '.pick button:first-child',
    returnToSession = () => click('.decisions .exit, .decisions .return-btn')
  const is = async (s) => assert.ok(await el(s).isVisible(), s + ' must be visible')
  const check = async (s, value) => assert.equal((await el(s).textContent()).trim(), value)
  const disabled = async (s) => assert.ok(await el(s).isDisabled(), s + ' must be disabled')
  const absent = async (s) => assert.equal(await el(s).count(), 0, s + ' should be absent')

  await el('.mark-read').waitFor()
  await check('.decCount', '2')
  await shot('F04')
  await click('.focus-btn')
  await shot('F05')
  await page.keyboard.press('Escape')
  await click('.mark-read')
  await shot('F06')
  await click('.handle')
  await disabled('.assign')
  await click(choice)
  await shot('F07')
  await click('.assign')
  await disabled('.allow')
  await click('.details')
  await shot('F08')
  await demo('模拟审批前方案更新')
  await shot('F09')
  await click('.fresh')
  await click('.details')
  await shot('F10')
  await click('.allow')
  await absent('.decCount')
  await shot('F11')
  await click('.return-btn')
  await shot('F12')
  await reset()
  await click('.bot-link')
  await shot('F01')
  await click('.view-events')
  await shot('F03')
  await click('.event-log button')
  await click('.all-eight')
  await shot('F02')
  await click('.all-eight')
  await click('.decision-link:nth-child(3)')
  await click('.details')
  await demo('模拟审批前方案更新')
  await disabled('.allow')
  await click('.fresh')
  await disabled('.allow')
  await click('.details')
  await click('.allow')
  await is('.assign')
  await demo('模拟整批等待决定')
  await shot('F13')
  await click('.dismiss')
  await absent('.pulse')
  await reset()
  await demo('模拟后台任务完成')
  await absent('.pulse')
  await demo('模拟后台任务完成')
  await is('.block-all')
  await reset()
  await el(ta).fill('保留我正在写的草稿，看看我选中了哪一段。')
  await el('.code-line[data-line="44"]').click()
  const scroll = await el('.codebox').evaluate((n) => {
    n.scrollTop = 34
    return n.scrollTop
  })
  await el(ta).evaluate((n) => {
    n.focus()
    n.setSelectionRange(4, 9)
  })
  await click('.inbox-link')
  await click('.targets button:first-child')
  await click(choice)
  await click('.assign')
  await check('.assign', '开始 1 项只读分析')
  await click('.later')
  await click('.later')
  await check('.decCount', '2')
  await returnToSession()
  await el('.resume').waitFor()
  await el(ta + ':focus').waitFor()
  assert.equal(await el('.codebox').evaluate((n) => n.scrollTop), scroll)
  assert.deepEqual(
    await el(ta).evaluate((n) => [
      n.selectionStart,
      n.selectionEnd,
      document.activeElement === n,
      n.value,
    ]),
    [4, 9, true, '保留我正在写的草稿，看看我选中了哪一段。'],
  )
  await check('.jump', 'invitation.ts · 44')

  await click('.bot-link')
  await is('.holding')
  await click('.switch')
  await el('.holding').waitFor({ state: 'detached' })
  await click('.all-eight')
  assert.equal(await el('.everything>div').count(), 8)
  await click('.all-eight')
  await click('.decision-link:nth-child(3)')
  await click('.adjust')
  await el('.adjust-form textarea').fill('补一个并发重试的测试')
  await click('.adjust-form .mini')
  await check('.decCount', '1')
  await returnToSession()
  await reset()
  await click('.tabs-file button:nth-child(2)')
  await click('.mark-read')
  await click('.dismiss')
  await absent('.pulse')
  await click('.inbox-link')
  await click('.later')
  await click('.reject')
  await check('.decCount', '1')
  await returnToSession()
  await el('.jump').waitFor()
  await check('.jump', 'invitation.test.ts · 29')
  await click('.send')
  await is('.pulse')
  await reset()
  await click('.focus-btn')
  await page.getByText('随时显示摘要', { exact: true }).click()
  await is('.pulse')
  await reset()
  await demo('查看 MR 检视')
  await shot('62')
  await click('.mr-sim')
  await shot('62A')
  await click('.back')
  await is('.resume')
}
