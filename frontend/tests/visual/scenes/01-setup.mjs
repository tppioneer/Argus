import assert from 'node:assert/strict'

// 首次扫描、选择接入范围、设置默认模型和打开第一个项目。
export const ids = ['01', '02', '02A', '03', '04', '05', '06']

export default async function run({ page, open, shot }) {
  const el = (selector) => page.locator(selector),
    click = (selector) => el(selector).click()
  // 仅冻结欢迎页的短暂扫描帧，随后恢复计时，让接入流程正常完成。
  const scanStart = Date.UTC(2026, 0, 1)
  await page.clock.install({ time: new Date(scanStart) })
  await page.clock.pauseAt(new Date(scanStart + 1000))
  await open('argus-modes.html#onboard')
  await el('.fr-radar').waitFor()
  assert.equal(await el('.fr-orbit').count(), 4)
  assert.equal(await el('.fr-radar h1').textContent(), '欢迎使用 Argus')
  await el('.fr-radar').evaluate((node) => {
    for (const anim of node.getAnimations({ subtree: true })) {
      if (!['fr-scan', 'fr-sweep'].includes(anim.animationName)) continue
      anim.pause()
      anim.currentTime = anim.animationName === 'fr-scan' ? 240 : 610
    }
  })
  await shot('01')
  await page.clock.resume()
  await el('.dr-choose').waitFor()
  assert.deepEqual(await el('.dr-pick').evaluateAll((es) => es.map((e) => e.getAttribute('aria-label'))), [
    'Codex',
    'ZCode',
    'DeepSeek Harness',
    'Claude Code',
  ])
  for (const agent of ['Codex', 'ZCode', 'DeepSeek Harness'])
    await click('.dr-pick[aria-label="' + agent + '"]')
  await shot('02')
  await click('.dr-import')
  const scope = (s) => el('.dr-history [role=radio]').nth(s)
  assert.equal(await scope(0).getAttribute('aria-checked'), 'true')
  await shot('02A')
  await scope(1).click()
  assert.equal(await scope(1).getAttribute('aria-checked'), 'true')
  await click('.dr-index')
  assert.ok(await scope(0).isDisabled())
  await click('.dr-index')
  await scope(0).click()
  await click('.dr-history .primary')
  await click('.dr-edit[aria-label="设置 ZCode 的模型"]')
  await click('.dr-select[aria-label="GLM-4.5-Air"]')
  await click('.dr-star[aria-label="将 GLM-5 设为默认"]')
  await shot('03')
  await click('.dr-footer .primary')
  await click('.dr-choose .primary')
  await el('.dr-input').waitFor()
  const button = (name) => page.getByRole('button', { name, exact: true })
  await button('设置').click()
  await button('Agent 与模型').click()
  await shot('04')
  await button('管理 Codex').click()
  const indexSwitch = page.getByRole('switch', { name: '在本机建立会话索引' })
  await indexSwitch.click()
  assert.ok(await page.getByRole('radio', { name: '仅已添加的项目' }).isDisabled())
  await indexSwitch.click()
  await button('返回 Agent 接入').click()
  await button('管理 ZCode').click()
  await shot('05')
  await button('完成').click()

  await open('argus-home.html')
  await el('.fr-open').waitFor()
  await shot('06')
}
