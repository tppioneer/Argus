import assert from 'node:assert/strict'

// Only exercise visible fixture controls. The Windows host is shared with the
// desktop walkthrough, but this journey uses no model or project commands.
export async function reviewMock(page, click, capture) {
  const shot = (name) => capture('codex-mock-' + name)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const choose = async (name, value) => {
    await page.getByRole('combobox', { name, exact: true }).click()
    await page.getByRole('option', { name: value, exact: true }).click()
  }
  await click('Mock 体验')
  const draft = page.getByRole('textbox', { name: '会话草稿' })
  const card = page.locator('.sample-compose .live-question')
  const input = card.getByRole('radio').first()
  await input.waitFor()
  assert.equal(await card.locator('input:checked').count(), 0)
  assert(await button('确认选择').isDisabled())
  await shot('question')
  await input.check()
  await card.locator('.question-head').click()
  await card.locator('.question-head').click()
  assert(await input.isChecked())
  await draft.fill('稍后再核对登录状态')
  await draft.evaluate((el) => el.setSelectionRange(2, 5))
  const reader = page.locator('.review-main.live .sample-reader')
  const top = await reader.evaluate((el) => ((el.scrollTop = 82), el.scrollTop))
  await page.locator('.rehearsal nav button').first().click()
  assert(await page.getByRole('dialog').getByRole('radio').first().isChecked())
  await shot('inbox')
  await click('确认并继续')
  await page
    .locator('.sample-compose')
    .getByText(/已确认/)
    .waitFor()
  assert.deepEqual(
    await draft.evaluate((el) => [
      el.value,
      el.selectionStart,
      el.selectionEnd,
      document.activeElement === el,
    ]),
    ['稍后再核对登录状态', 2, 5, true],
  )
  assert.equal(await reader.evaluate((el) => el.scrollTop), top)
  await shot('answer')
  await click('设置')
  await choose('颜色模式', '深色')
  await shot('settings')
  await choose('颜色模式', '浅色')
  await page.getByRole('dialog').getByRole('button', { name: '关闭', exact: true }).click()
  await click('归档会话')
  await shot('archive')
  await click('恢复会话')
  assert.equal(await draft.inputValue(), '稍后再核对登录状态')
  await click('我的 Bot')
  await click('打开 巡检助手')
  await page.locator('.project-bots .relay-welcome').waitFor()
  await shot('v5-home')
  await page.getByRole('button', {name:'六张问题单',exact:true}).click()
  const sample = page.locator('.sample-home button')
  const rows = page.locator('.sample-task')
  const message = page.getByRole('textbox', { name: '小汐消息' })
  const desktop = { width: 1340, height: 836 }
  // Measure before click() can scroll a clipped button into view.
  async function checkActions() {
    for (const name of ['暂停执行', '处理 3 项决定', '推进演示']) {
      const hit = await button(name).evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return (
          !el.disabled &&
          [2, height / 2, height - 2].every((dy) =>
            el.contains(document.elementFromPoint(x + width / 2, y + dy)),
          )
        )
      })
      assert(hit, name + ' 应完整可点击')
    }
    const layout = await page.locator('.review-main:not([hidden])').evaluate((root) =>
      ['.sample-execution', '.review-actions', '.sample-reply', '.review-input'].map((selector) => {
        const { top, bottom } = root.querySelector(selector).getBoundingClientRect()
        return [top, bottom]
      }),
    )
    for (let i = 1; i < layout.length; i++) assert(layout[i - 1][1] <= layout[i][0])
    assert(layout.at(-1)[1] <= (await page.evaluate(() => innerHeight)))
    return layout
  }
  async function plan(automatic) {
    await page.setViewportSize(desktop)
    await sample.click()
    if (automatic) await choose('交付权限', '自动创建 MR')
    else await shot('goal')
    await click('发送目标')
    await click('查看拆解方案')
    assert.equal(await rows.count(), 4)
    await message.fill('#1053 和 #1054 分开处理，其他按你的建议来。')
    await message.press('Enter')
    await rows.nth(4).waitFor()
    assert.equal(await rows.count(), 5)
    if (automatic) {
      assert(await button('核对授权').isDisabled())
      await page.getByLabel('自动交付目标').fill('release/next')
    } else await shot('plan')
    await click('核对授权')
    const dialog = page.getByRole('dialog')
    if (automatic) {
      const scope = await dialog.innerText()
      for (const word of [
        'orbit/orbit-web',
        'origin',
        'release/next',
        '创建 MR',
        'fix/orbit-1051',
        '5 项',
      ])
        assert(scope.includes(word), word)
      await shot('automatic')
    }
    await click('确认拆分并派发')
    await page.getByText('小汐 · 3 / 3').waitFor()
    if (automatic) await click('追加两单')
    else {
      await message.fill('再帮我处理 #1056 和 #1057')
      await message.press('Enter')
    }
    await page.getByText(/#1057 单独排队/).waitFor()
    assert.equal(await rows.count(), 6)
    assert.match(await rows.nth(1).innerText(), /#1056/)
    assert.match(await rows.last().innerText(), /仅限只读分析/)
    assert.match(await rows.last().innerText(), /排队中/)
    await page.evaluate(() => document.fonts.ready)
    await checkActions()
    await shot(automatic ? 'queued-mr' : 'queued-manual')
    await click('暂停执行')
    await click('恢复执行')
    await click('折叠任务')
    await click('展开任务')
    await page.setViewportSize({ width: 1000, height: 600 })
    const fixed = await checkActions()
    const list = page.locator('.sample-execution .review-card')
    const scrolled = await list.evaluate((el) => {
      el.scrollTop = el.scrollHeight
      const last = el.lastElementChild.getBoundingClientRect()
      return (
        el.scrollTop > 0 &&
        last.top >= el.firstElementChild.getBoundingClientRect().bottom &&
        last.bottom <= el.getBoundingClientRect().bottom + 1
      )
    })
    assert(scrolled, '任务清单应能独立滚动到 #1057')
    assert.deepEqual(await checkActions(), fixed)
    if (!automatic) await shot('queued-scroll')
    await page.setViewportSize(desktop)
    await click('推进演示')
    assert.match(await rows.last().innerText(), /分析中/)
    if (!automatic) await shot('added')
    await click('处理 3 项决定')
    await click('确认这两项规则')
    if (!automatic) await shot('separate')
    await click('仅允许 #1057 修改与测试')
    await click('完成验证')
    await page.locator('.branch-row').last().waitFor()
  }
  await plan(false)
  const box = page.getByRole('checkbox', { name: 'fix/orbit-1051' })
  await box.check()
  await page.getByLabel('目标分支').fill('release/next')
  await page.locator('.branch-row button').nth(1).click()
  await shot('diff')
  await page.getByRole('dialog').getByRole('button', { name: '关闭', exact: true }).click()
  await click('核对交付')
  await click('确认交付')
  await click('返回任务')
  await click('交付预览')
  await click('重新选择分支')
  assert(await box.isChecked())
  assert.equal(await page.locator('.branch-row input:checked').count(), 1)
  assert.match(await page.getByRole('combobox', { name: '交付级别' }).innerText(), /仅提交/)
  assert(await button('已完成所选步骤').isDisabled())
  await shot('partial')
  await choose('交付级别', '提交并创建 MR')
  await click('核对交付')
  assert.equal(await page.locator('dialog .review-card span').innerText(), '推送 → 创建 MR')
  await shot('next')
  await click('确认交付')
  assert.equal(await page.locator('.branch-row').filter({ hasText: '未交付' }).count(), 5)
  await click('重新体验')
  await plan(true)
  assert.equal(await page.locator('.branch-row').filter({ hasText: '待检视' }).count(), 5)
  assert.match(await page.locator('.branch-row').last().innerText(), /未交付/)
  await shot('receipt')
  await click('退出体验')
  await button('Mock 体验').waitFor()
  console.log('MOCK-UI review completed UI-02 UI-06 UI-12 UI-24')
}
