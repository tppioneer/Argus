import assert from 'node:assert/strict'
export const ids = [
  'B01',
  'B02',
  'B03',
  'B04',
  'B05',
  'B05A',
  'B05B',
  'B05C',
  'B06',
  'B07',
  'B08',
  'B09',
  'B10',
  'B11',
  'B12',
  'B13',
]
export default async function run({ page, open, shot }) {
  const el = (s) => page.locator(s)
  const click = (s) => el(s).click()
  const action = (name) => page.getByRole('button', { name }).first().click()
  const next = () => action('推进演示')
  const check = async (s, re) => assert.match(await el(s).innerText(), re)
  await open('argus-bot.html#six')
  await el('.six-input').waitFor()
  await shot('B01')
  await action('发送目标')
  await shot('B02')
  await action('查看拆解方案')
  assert.equal(await el('.six-row').count(), 4)
  await shot('B03')
  await action('试试将')
  await action('发送调整')
  assert.equal(await el('.six-row').count(), 5)
  await shot('B04')
  await action('确认拆分并派发')
  await check('.six header', /3 项执行中/)
  await shot('B05')
  const chat = page.getByLabel('继续对话')
  const send = async (text) => {
    await chat.fill(text)
    await chat.press('Enter')
  }
  await send('再帮我处理 #1056 和 #1057')
  await check('.six header', /8 张问题单 · 6 个执行任务/)
  assert.equal(await el('.six-task').count(), 6)
  await check('.six-panel', /排队中/)
  await shot('B05A')
  await action('优先 #1057')
  await check('.six-panel', /优先 · 下一个空闲名额/)
  await shot('B05B')
  await action('折叠任务')
  await action('问进度')
  await check('.six-history', /8 张单，6 个任务/)
  await shot('B05C')
  await action('展开任务')
  await action('查看工作区')
  assert.equal(await el('.six-tree').count(), 6)
  assert.equal(new Set((await el('.six-panel').innerText()).match(/fix\/orbit-\d+/g)).size, 3)
  await shot('B06')
  await action('返回进度')
  await next()
  await check('.six header', /3 项已验证/)
  await action('待处理')
  await action('进入人工退款审核')
  await shot('B07')
  await action('确认决定')
  await check('.six-question', /#1054/)
  await action('返回 Bot')
  await click('.six-ask')
  await check('.six-question', /#1054/)
  await action('返回已有订单')
  await shot('B08')
  await action('确认决定')
  await check('.six-panel', /等待 04/)
  await next()
  await check('.six-panel', /独立分支继续/)
  await shot('B09')
  await next()
  assert.equal(await el('.six-branch').count(), 6)
  assert.equal(await el('a[download]').count(), 0)
  await check('.six header', /8 张问题单/)
  await shot('B10')
  await el('.six-branch button').nth(1).click()
  await check('.six-panel', /#1056/)
  await shot('B11')
  await action('返回交付清单')
  await page.getByLabel('全选分支').uncheck()
  await page.getByLabel('选择 fix/orbit-1051').check()
  await action('提交并创建 MR')
  assert.equal(await el('.six-confirm').count(), 1)
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await page.getByLabel('全选分支').check()
  await action('提交并创建 MR')
  await shot('B12')
  await action('确认提交、推送、创建 MR')
  await check('.six-git', /!206/)
  await shot('B13')
  await send('#1056 的结果呢？')
  await check('.six-last', /!202/)
  await action('重新演练')
  await page.getByLabel('交付授权').selectOption('0')
  await action('发送目标')
  await action('查看拆解方案')
  assert.equal(await page.getByRole('button', { name: '确认拆分并派发' }).count(), 0)
  await action('返回调整授权')
  await page.getByLabel('交付授权').selectOption('1')
  await page.getByLabel('本批授权').selectOption('manual')
  await action('发送目标')
  await action('查看拆解方案')
  await action('确认拆分并派发')
  assert.equal(await el('.six-state[data-phase="执行中"]').count(), 0)
  assert.ok(await page.getByRole('button', { name: '推进演示' }).isDisabled())
  await click('.bs-new')
  await click('.six-launch')
  await check('.six-ask', /6 项决定/)
}
