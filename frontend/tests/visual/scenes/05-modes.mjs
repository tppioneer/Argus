import assert from 'node:assert/strict'

// 模型负载调度、独立会话、团队分工和并行执行。
export const ids = [
  '09',
  '14',
  '15',
  '16',
  '17',
  '18',
  '19',
  '29',
  '30',
  '31',
  '32',
  '32A',
  '33',
  '33A',
  '34',
  '34A',
]

export default async function run({ page, open, shot }) {
  const el = (selector) => page.locator(selector),
    click = (selector) => el(selector).click()
  await open('argus-modes.html#select')
  const records = await page.evaluate(() =>
    ['argus-win-history-v1', 'argus-v2-focus-chats'].map((k) => [k, localStorage.getItem(k)]),
  )
  await el('.dr-input').waitFor()
  await shot('09')
  const before = await el('.dr-input').boundingBox()
  await click('.dr-picked')
  await shot('14')
  assert.deepEqual(before, await el('.dr-input').boundingBox())
  await click('.dr-target .dr-auto')
  await click('.dr-send')
  assert.match(await el('.sm-dialog').innerText(), /GPT-5.3-Codex/)
  await shot('15')
  await click('.sm-assign')
  await el('.dr-notice').waitFor({ state: 'hidden' })
  await el('.dr-input textarea').fill('检查新用户注册时验证码失效的问题。')
  await click('.dr-picked')
  assert.equal(await el('.dr-estimate b').innerText(), 'GPT-5.4 mini')
  await shot('16')
  await page.keyboard.press('Escape')
  await click('.sm-running')
  await shot('17')
  await click('.sm-end')
  assert.equal(await el('.dr-estimate b').innerText(), 'GPT-5.3-Codex')
  // 18 以后是独立的演练，不继承 16 中刚创建的项目记录。
  await page.evaluate((items) => {
    for (const [key, value] of items) {
      if (value === null) localStorage.removeItem(key)
      else localStorage.setItem(key, value)
    }
  }, records)
  // 用直接入口复现不同任务的初始状态。弹出的选择器不应推动编辑器。
  const route = async (name, anchor) => {
    await open('argus-modes.html#' + name)
    await el(anchor).first().waitFor()
    const labels = await el('.navlist button').allTextContents()
    assert.deepEqual(
      labels.map((s) => s.replace(/[0-9]+/g, '').trim()),
      ['新建会话', '搜索', '待处理', '我的 Bot'],
    )
    assert.doesNotMatch(await el('body').innerText(), /批量任务|反代|QPS|Bot 配置/)
  }
  await route('batch-pool', '.b-settings')
  assert.equal(await el('.ap-pool-step').count(), 0)
  assert.match(await el('.ap-rate-note').innerText(), /429/)
  await shot('18')
  await route('batch-log', '.b-log')
  assert.match(await el('.b-log').innerText(), /429/)
  assert.equal(await el('.b-attempts .b-attempt').count(), 1)
  assert.match(await el('.b-response').innerText(), /HTTP 429 Too Many Requests/)
  assert.match(await el('.b-success').innerText(), /Claude Sonnet 4.6/)
  assert.doesNotMatch(await el('.b-log').innerText(), /重试|冷却|自动尝试/)
  await shot('19')
  await route('team-new', '.dr-input')
  await shot('29')
  await route('team', '.graph')
  await shot('30')
  await route('compare-new', '.dr-input')
  await shot('31')
  await route('compare-live', '.pc-view-logs')
  await shot('32')
  await click('.pc-view-logs')
  await el('.pc-log-grid').evaluate((n) => n.scrollIntoView({ block: 'end' }))
  await shot('32A')
  assert.equal(await el('.pc-decision-dock .pc-ques-action').count(), 1)
  assert.equal(await el('.pc-live-layout .pc-reply').count(), 0)
  await click('.pc-ques-action .primary')
  await el('.pc-priority').waitFor()
  assert.equal(await el('.navlist .count').count(), 0)
  await route('parallel', '.pc-card')
  await shot('33')
  await click('.pc-priority button:nth-of-type(2)')
  await click('.pcev-title button:nth-of-type(2)')
  await shot('33A')
  await click('.pc-footer .primary')
  assert.match(await el('.pc-footer .primary').textContent(), /采用 Claude Code 方案/)
  await route('compare-code', '.pc-codehead')
  await shot('34')
  await click('.pc-footer .primary')
  await shot('34A')
}
