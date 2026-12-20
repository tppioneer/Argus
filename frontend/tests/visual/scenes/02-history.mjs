import assert from 'node:assert/strict'

// 预览、批量移出、按来源筛选、移回和续聊。原始时间决定排序。
export const ids = ['07A', '07B', '07C', '07D', '07E', '07F']

export default async function run({ page, open, shot }) {
  await open('argus-history.html#project')
  const click = (selector) => page.locator(selector).first().click()
  await page.locator('.segments').waitFor()
  await shot('07A')
  await click('.his')
  await click('[data-id="3"] .summary')
  await shot('07B')
  await page.keyboard.press('Escape')
  await click('[data-id="3"] [role="checkbox"]')
  await click('[data-id="4"] [role="checkbox"]')
  await shot('07C')
  await click('.apply')
  assert.equal(await page.locator('.row').count(), 7)
  assert.deepEqual(await page.locator('.row').evaluateAll((rr) => rr.map((r) => r.dataset.id)), [
    '0',
    '1',
    '2',
    '3',
    '4',
    '5',
    '7',
  ])
  await shot('07D')
  await click('.toast button:last-child')
  await click('.field')
  await shot('07E')
  await click('.filterMenu button:nth-child(3)')
  assert.equal(await page.locator('.row').count(), 3)
  await page.locator('.row').nth(1).click({ button: 'right' })
  await shot('07F')
  await click('.actionmenu .move')
  await click('.toast button')
  assert.equal(await page.locator('.row').count(), 3)
  await click('.his')
  await click('.row .summary')
  await page.fill('textarea', '按上次的方案继续分析')
  await click('.drawer .composer button')
  assert.equal(await page.locator('.user').count(), 2)
  assert.ok((await page.locator('.conversation').innerText()).includes('对比度不足'))
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.row').count(), 8)
  assert.equal(await page.locator('.row').first().getAttribute('data-id'), '6')
}
