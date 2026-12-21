import assert from 'node:assert/strict'

// 独立会话就地审批，同项目并行工作区，以及当前对话的追加和汇总。
export const ids = [
  '39',
  '44',
  '44A',
  '44B',
  '45',
  '46',
  '47',
  '48',
  '49',
  '50',
  '51',
  '52',
  '53',
  '55',
  '58',
  '59',
  '60',
]

export default async function run({ page, open, shot }) {
  const el = (selector) => page.locator(selector),
    click = (selector) => el(selector).click()
  await open('argus-bot.html')
  await el('.bs-start').waitFor()
  assert.equal(await el('.rl-from').count(), 0)
  await shot('39')
  await el('.rl-thread').first().click()
  assert.ok(await el('.rl-approve').isEnabled())
  await shot('44')
  await click('.rl-approve')
  await el('.rl-tree').waitFor()
  await click('.rl-step')
  assert.match(await el('.rl-approval').innerText(), /本会话/)
  assert.equal(await el('.rl-artifact, .rl-from').count(), 0)
  await open('argus-bot.html#session')
  const action = (name) => page.getByRole('button', { name, exact: true }).click()
  const input = el('.rl-approval + .rl-feedback textarea')
  await input.fill('补充需求')
  assert.ok(await el('.rl-approve').isDisabled())
  assert.ok(await el('[data-decision="decline"]').isDisabled())
  await input.fill('')
  await action('拒绝')
  assert.equal(await el('.rl-approve,.rl-tree').count(), 0)
  await shot('44B')
  await el('.rl-feedback textarea').fill('增加弱网下的验证用例。')
  await click('.rl-feedback .bs-send')
  await click('.rl-step')
  assert.match(await el('.rl-approval').innerText(), /v2/)
  await open('argus-bot.html')
  await click('.navlist button:first-child')
  await page.getByLabel('仅分析', { exact: true }).check()
  await el('.rl-compose textarea').fill('弱网下重复提交订单')
  await click('.rl-compose .bs-send')
  await click('.rl-step')
  await el('.rl-analysis-note').waitFor()
  assert.equal(await el('.rl-approve,.rl-tree,.rl-write-scope,.rl-feedback').count(), 0)
  assert.doesNotMatch(await el('.rl-session').innerText(), /修改方案|写入范围|开始修复|拒绝/)
  await shot('44A')
  await open('argus-bot.html')
  const send = () => click('.rl-compose .bs-send')
  const expand = (id) => click('[data-session="S-' + id + '"] .rl-item')
  await el('.be-pick').first().click()
  await shot('45')
  await send()
  assert.equal(await el('.rl-analysis').count(), 2)
  assert.equal(await el('.rl-tree').count(), 0)
  await shot('46')
  await click('.rl-board .rl-step')
  await shot('47')
  await expand(1050)
  await shot('48')
  await click('.rl-approve')
  assert.equal(await el('.rl-tree').count(), 1)
  assert.equal(await el('.rl-review').count(), 1)
  await shot('49')
  await expand(1053)
  await click('.rl-approve')
  assert.equal(await el('.rl-fix').count(), 2)
  const paths = await el('.rl-tree').evaluateAll((nodes) => nodes.map((n) => n.title))
  assert.equal(new Set(paths).size, 2)
  assert.ok(paths.every((path) => path.includes('orbit-web')))
  await shot('50')
  await expand(1053)
  await click('.rl-open')
  assert.equal(await el('.rl-tree').getAttribute('title'), paths[1])
  await shot('51')
  await click('.rl-back')
  await el('.rl-compose textarea').fill('批量上传在第十个文件处中断')
  await send()
  assert.equal(await el('.rl-fix').count(), 2)
  assert.equal(await el('.rl-analysis').count(), 1)
  await shot('59')
  await click('.bs-new')
  await el('.rl-compose textarea').fill('查看进度')
  await send()
  assert.match(await el('.rl-compose [role=status]').innerText(), /当前共 3 项/)
  await click('.bs-history')
  await click('.rl-history')
  assert.equal(await el('.rl-line').count(), 3)
  await open('argus-bot.html')
  await el('.be-pick').nth(1).click()
  await shot('52')
  await send()
  assert.equal(await el('.rl-analysis').count(), 2)
  await shot('53')
  await click('.rl-board .rl-step')
  await expand(1050)
  await shot('55')
  await click('.rl-open')
  await el('.rl-feedback textarea').fill('再补一个用例，检查多选状态在翻页后是否保留。')
  await click('.rl-feedback .bs-send')
  await click('.rl-step')
  await click('.rl-approve')
  await click('.rl-back')
  await expand(1050)
  await click('.rl-open')
  assert.match(await el('.rl-confirmed').innerText(), /S-1050/)
  await shot('58')
  await click('.rl-step')
  await click('.rl-back')
  assert.equal(await el('.rl-review').count(), 1)
  await expand(1051)
  await click('.rl-approve')
  await click('.rl-board .rl-step')
  assert.equal(await el('.rl-done').count(), 2)
  await expand(1050)
  await shot('60')
}
