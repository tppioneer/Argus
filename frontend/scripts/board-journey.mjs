import assert from 'node:assert/strict'
export async function boardJourney(run) {
  await run(async (page, click, capture) => {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1340,
      height: 836,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await page.evaluate(() => localStorage.setItem('argus-agents', '["codex"]'))
    const direct = process.argv[2] === '--boards-direct'
    const record = async (name, hover, png) => {
      if (!direct || name.startsWith('wb-bot-') || ['wb-pick6', 'wb-sent', 'wb-after'].includes(name))
        await capture(name, hover, png)
    }
    await walk(page, click, record, direct, cdp)
  })
}
export async function walk(page, click, capture, direct = false, cdp) {
  const call = (name, ...args) =>
    page.evaluate(
      ([m, ...a]) =>
        window.wails.Call.ByName('argus.local/desktop/internal/live.Service.' + m, ...a),
      [name, ...args],
    )
  const keys = await call('CaptureBoardSessions')
  const candidates = await call('BoardCandidates')
  const checks = async (n, r, w) => {
    const counts = await page.locator('.wb-legend b').allTextContents()
    assert.deepEqual(counts.map(Number), [n, r, w])
  }
  const save = (Name, Members = []) =>
    call('SaveBoard', { ID: '', Name, View: 'auto', Revision: 0, Members })
  await save('日常工作', [keys[0], keys[2]])
  await save('个人项目')
  await page.reload()
  const gallery = page.locator('.wb-gallery')
  const tile = (name) => gallery.getByRole('button', { name, exact: true })
  await click('工作台')
  await tile('日常工作').locator('.wb-stats b').first().waitFor()
  assert.equal(await gallery.locator('.wb-tile').count(), 2)
  await capture('wb-start')
  await click('新建台面')
  await page.getByLabel('台面名称').fill('产品研发')
  await capture('wb-new')
  await click('创建台面')
  await page.locator('.wb-empty').waitFor()
  await capture('wb-empty')
  await click('关联会话')
  for (const title of [
    '用户访谈整理',
    '首页布局优化',
    '发布计划',
    '支付接口联调',
    '登录方案确认',
    '测试报告',
  ]) {
    await page.getByRole('checkbox', { name: title, exact: true }).check()
  }
  await capture('wb-link')
  await click('确认关联')
  await page.locator('.wb-card').nth(5).waitFor()
  await checks(2, 2, 2)
  await capture('wb-board')
  if (!direct) {
    const project = page.locator('aside .rail-group').filter({
      has: page.locator('.project-row').getByText('Argus', { exact: true }),
    })
    const toggle = project.locator('.project-row > button').first()
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
    const sessions = project.locator('button.thread')
    const more = project.locator('.rail-more')
    assert.equal(await sessions.count(), 10)
    await more.click()
    await sessions.nth(10).waitFor()
    assert.equal(await sessions.count(), 42)
    await checks(2, 2, 2)
    await capture('sb-inline')
    await sessions.nth(10).click()
    await click('返回台面')
    await page.locator('.wb-card').nth(5).waitFor()
    assert.equal(await sessions.count(), 42)
    await project.locator('.rail-collapse').click()
    assert.equal(await sessions.count(), 10)
    await capture('sb-restored')
  }
  await page.locator('.wb-legend .wb-wait').hover()
  await capture('wb-focus', true)
  await click('返回台面列表')
  const product = tile('产品研发')
  await product.locator('.wb-stats b').first().waitFor()
  assert.deepEqual(await product.locator('.wb-stats b').allTextContents(), ['2', '2', '2'])
  assert.equal(await product.evaluate((el) => el === document.activeElement), true)
  await capture('wb-gallery')
  await page.emulateMedia({ colorScheme: 'dark' })
  await capture('wb-gallery-dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await product.click()
  await page.locator('.wb-card').nth(5).waitFor()
  await click('放大')
  await capture('wb-zoomed')
  await click('适应窗口')
  await page.locator('.wb-card').filter({ hasText: '登录方案确认' }).click()
  await page.locator('.live-question').waitFor()
  await capture('wb-s4')
  if (direct) {
    const choices = page.locator('.live-question input[type=radio]')
    assert.equal(await page.locator('.live-question input:checked').count(), 0)
    await choices.first().check()
    await capture('wb-pick6')
    await click('确认选择')
    await page.locator('.wb-sending').waitFor()
    await call('CaptureBoardProgress')
    await page.locator('.wb-sending').waitFor({ state: 'detached' })
    await capture('wb-sent')
    await click('返回台面')
    await page.locator('.wb-card.wb-run').filter({ hasText: '登录方案确认' }).waitFor()
    await checks(2, 3, 1)
    await capture('wb-after')
    if (cdp) {
      const board = await call('CaptureBotBoard')
      const view = await call('ReadBotBoard', board, '')
      assert.equal(view.Recent.length, 5)
      assert.equal(view.Cards.length, 5)
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1580, height: 926, deviceScaleFactor: 1, mobile: false,
      })
      await click('返回台面列表')
      const bot = tile('研发问题跟进')
      await bot.locator('.wb-stats b').first().waitFor()
      await capture('wb-bot-gallery')
      await bot.click()
      await page.locator('.bb-enter').waitFor()
      await capture('wb-bot-canvas')
      const menu = page.locator('.bb-switch > .dropdown .dropdown-trigger')
      await menu.click()
      await page.getByRole('option').filter({ hasText: '查看全部对话' }).waitFor()
      await capture('wb-bot-menu')
      await page.keyboard.press('Escape')
      await page.locator('.bb-alert button').first().click()
      const older = page.getByRole('option').filter({ hasText: '历史工单清理' }).first()
      await older.waitFor()
      await capture('wb-bot-wait')
      await older.click()
      await page.locator('.bb-out').waitFor()
      await capture('wb-bot-older')
      await menu.click()
      await page.getByRole('option').filter({hasText: '版本回归巡检'}).click()
      await page.locator('.bb-switch .dropdown-trigger').filter({hasText:'版本回归巡检'}).waitFor()
      await page.emulateMedia({colorScheme:'dark'})
      await capture('wb-bot-group')
    }
    return
  }
  await click('返回台面')
  await page.getByRole('combobox', { name: '台面视图' }).click()
  await capture('wb-views')
  await page.keyboard.press('Escape')
  const grow = async (count) => {
    await click('关联会话')
    const rows = page.locator('.wb-option input')
    await rows.first().waitFor()
    const first = count === 6 ? 6 : count === 18 ? 12 : 30
    const labels = keys
      .slice(first, first + count)
      .map((k) => candidates.find((c) => c.Key === k).Title)
    await rows.evaluateAll((elements, labels) => {
      for (const name of labels) elements.find((e) => e.getAttribute('aria-label') === name).click()
    }, labels)
    await page
      .locator('.wb-edit footer span b')
      .filter({ hasText: String(count) })
      .waitFor()
    await capture('wb-plus' + count)
    await click('确认关联')
    await page
      .locator('.wb-hub')
      .filter({ hasText: '/ ' + (count === 6 ? 12 : count === 18 ? 30 : 60) })
      .waitFor()
  }
  await grow(6)
  await checks(4, 6, 2)
  await capture('wb-twelve')
  await grow(18)
  await checks(16, 10, 4)
  await capture('wb-thirty')
  await page.emulateMedia({ colorScheme: 'dark' })
  await capture('wb-dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await page.locator('.wb-card.stack.wb-run').click()
  await capture('wb-work')
  await click('返回总览')
  await grow(30)
  await checks(26, 19, 15)
  await capture('wb-sixty')
  const delays = []
  for (let i = 0; i < 20; i++) {
    const active = i % 2 === 0
    const stamp = await call('CaptureBoardPulse', active)
    await page.waitForFunction(
      (n) => Number(document.querySelector('.wb-legend .wb-run b')?.textContent) === n,
      active ? 20 : 19,
    )
    delays.push(
      await page.evaluate(
        (start) =>
          new Promise((resolve) => requestAnimationFrame(() => resolve(Date.now() - start))),
        stamp,
      ),
    )
  }
  delays.sort((a, b) => a - b)
  console.log(
    'WB-11 host to rendered counts milliseconds',
    JSON.stringify({ samples: delays.length, p50: delays[9], p95: delays[18] }),
  )
  const measure = await page.evaluate(async () => {
    const byName = (m, ...args) =>
      window.wails.Call.ByName('argus.local/desktop/internal/live.Service.' + m, ...args)
    const board = (await byName('ListBoards')).find((b) => b.Members.length === 60)
    const first = await byName('ReadBoard', board.ID, '')
    const times = []
    for (let i = 0; i < 20; i++) {
      const now = performance.now()
      await byName('ReadBoard', board.ID, first.Cursor)
      times.push(performance.now() - now)
    }
    times.sort((a, b) => a - b)
    return { total: first.Total, samples: times.length, p50: times[9], p95: times[18] }
  })
  console.log('WB-11 idle cursor milliseconds', JSON.stringify(measure))
  await page.locator('.wb-card.stack.wb-wait').click()
  const queue = page.locator('.wb-rows>button')
  await queue.nth(14).waitFor()
  assert.match(await queue.nth(2).innerText(), /登录方案确认/)
  await capture('wb-queue')
  await queue.nth(2).click()
  const radios = page.locator('.live-question input[type=radio]')
  await radios.first().waitFor()
  assert.equal(await page.locator('.live-question input:checked').count(), 0)
  await capture('wb-question')
  await radios.first().check()
  await capture('wb-selected')
  await click('确认选择')
  await page.locator('.wb-sending').waitFor()
  await capture('wb-sending')
  const before = Date.now()
  await call('CaptureBoardProgress')
  await page.locator('.wb-sending').waitFor({ state: 'detached' })
  await capture('wb-answered')
  await click('返回待回复列表')
  await page.locator('.wb-next').waitFor()
  await checks(26, 20, 14)
  console.log('WB-11 change through visible return milliseconds', Date.now() - before)
  await capture('wb-next')
  await click('返回总览')
  await capture('wb-updated')
  await click('管理台面')
  const release = page.getByRole('checkbox', { name: '发布计划', exact: true })
  await page.locator('.wb-more').waitFor()
  if (!(await release.count())) await page.locator('.wb-more').click()
  await release.waitFor()
  await capture('wb-manage')
  await release.uncheck()
  await capture('wb-detach')
  await click('确认解除 1 个关联')
  await page.locator('.wb-hub').filter({ hasText: '/ 59' }).waitFor()
  await checks(26, 20, 13)
  await capture('wb-removed')
  await click('工作台')
  await product.locator('.wb-stats b').first().waitFor()
  assert.deepEqual(await product.locator('.wb-stats b').allTextContents(), ['26', '20', '13'])
  await capture('wb-gallery-updated')
  await tile('日常工作').click()
  await page.locator('.wb-card').filter({ hasText: '发布计划' }).waitFor()
  await capture('wb-shared')
  await click('管理台面')
  await click('删除台面')
  await capture('wb-delete')
  await click('删除')
  await product.waitFor()
  assert.equal(await gallery.locator('.wb-tile').count(), 2)
  await capture('wb-gallery-deleted')
  await product.click()
  await page.locator('.wb-hub').filter({ hasText: '/ 59' }).waitFor()
  await checks(26, 20, 13)
  const metrics = cdp ?? (await page.context().newCDPSession(page))
  await metrics.send('Emulation.setDeviceMetricsOverride', {
    width: 2048,
    height: 1152,
    deviceScaleFactor: 1.25,
    mobile: false,
  })
  for (const colorScheme of ['dark', 'light']) {
    await metrics.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: colorScheme }],
    })
    await page.waitForFunction(
      (mode) =>
        innerWidth === 2048 &&
        innerHeight === 1152 &&
        devicePixelRatio === 1.25 &&
        document.documentElement.dataset.theme === mode,
      colorScheme,
    )
    await page.waitForTimeout(400)
    const shot = await metrics.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
    const png = Buffer.from(shot.data, 'base64')
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [2560, 1440])
    await capture(colorScheme === 'dark' ? 'wb-board-2k' : 'wb-board-2k-light', false, png)
  }
  console.log(
    'WB-11 canvas',
    await page.evaluate(() => [
      innerWidth,
      innerHeight,
      devicePixelRatio,
      document.getAnimations().map((x) => x.animationName),
    ]),
  )
  await metrics.detach()
}
