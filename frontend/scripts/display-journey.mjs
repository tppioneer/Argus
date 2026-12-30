import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Rendering evidence only. Device emulation does not change Windows display settings.
export async function displayJourney({ page, ready, click, step, snapshot, capture, output }) {
  const cdp = await page.context().newCDPSession(page)
  const cases = [
    [1000, 600, 1],
    [1280, 720, 1],
    [1340, 836, 1],
    [1340, 836, 1.25],
    [1340, 836, 1.5],
  ]
  const metrics = []
  async function screens(name, selectors) {
    await ready()
    await page.mouse.move(1, 1)
    for (const [width, height, deviceScaleFactor] of cases) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor,
        mobile: false,
      })
      await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      })
      assert.deepEqual(await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]), [
        width,
        height,
        deviceScaleFactor,
      ])
      const boxes = await visibleControls(page, name, selectors, width, height)
      if (name === 'conversation' || name === 'approval') await wheelBounds(page, width, height)
      const filename = name + '-' + width + 'x' + height + '-' + deviceScaleFactor * 100 + '.png'
      const image = Buffer.from(
        (await cdp.send('Page.captureScreenshot', { format: 'png' })).data,
        'base64',
      )
      const size = [image.readUInt32BE(16), image.readUInt32BE(20)]
      assert(
        Math.abs(size[0] - width * deviceScaleFactor) <= 1 &&
          Math.abs(size[1] - height * deviceScaleFactor) <= 1,
      )
      writeFileSync(join(output, filename), image)
      metrics.push({ filename, width, height, deviceScaleFactor, size, boxes })
      console.log('Display', filename, size)
    }
    await cdp.send('Emulation.clearDeviceMetricsOverride')
    await page.setViewportSize({ width: 1340, height: 836 })
  }
  await click('打开本地项目')
  const choose = async (name) => {
    await page.getByRole('dialog').locator('.list button').filter({ hasText: name }).click()
    await page.locator('.project-page h1').filter({ hasText: name }).waitFor()
    await ready()
  }
  await choose('Orbit Web')
  await screens('project', ['.project-page header .primary', '.empty .link'])
  await page.locator('.project-page header .primary').click()
  await composeTwoLines({ page, cdp, snapshot })
  await click('添加项目')
  await choose('Nova API')
  for (let i = 0; i < 4; i++) await step('advance')
  await page.locator('nav b').filter({ hasText: '1' }).waitFor()
  await step('offline')
  await page.getByRole('button', { name: '重新连接' }).waitFor()
  await capture('project-disconnected')
  await click('重新连接')
  await page.locator('.project-page .empty .link').waitFor()
  assert.equal(await page.locator('.session-row').count(), 0)
  assert.match(await page.locator('.project-page h1').innerText(), /Nova API/)
  await capture('project-restored')
  const framePositions = () =>
    page.evaluate(() => ({
      divider: document.querySelector('.titlebar').getBoundingClientRect().bottom,
      navigation: document.querySelector('.rail-v3 nav').getBoundingClientRect().top,
      buttons: Array.from(document.querySelectorAll('.caption button'), (button) => {
        const { top, height } = button.getBoundingClientRect()
        return top + height / 2
      }),
    }))
  await click('工作台')
  await page.locator('.wb-gallery').waitFor()
  const boardFrame = await framePositions()
  await page.locator('aside .thread').first().click()
  await page.locator('.thread-title .waiting').waitFor()
  assert.deepEqual(await framePositions(), boardFrame, '切换到已有会话时窗口顶栏和侧栏应保持原位')
  await page.getByRole('radio').first().check()
  await screens('conversation', ['.question .confirm', '.write-space textarea'])
  await page.locator('nav button').filter({ hasText: '待处理' }).click()
  await page.locator('.inbox-row').first().click()
  await screens('inbox', ['.inbox-content .confirm', '.inbox-view header button'])
  await page.keyboard.press('Escape')
  await page.emulateMedia({ forcedColors: 'active' })
  await page.locator('.thread-title .waiting').waitFor()
  assert.match(await page.locator('.thread-title .waiting').innerText(), /待处理/)
  await capture('forced-waiting')
  await click('确认选择')
  await ready()
  for (let i = 0; i < 3; i++) await step('advance')
  await click('生成分析报告')
  await ready()
  await step('pause')
  await page.locator('.thread-title .failed').waitFor()
  assert.match(await page.locator('.thread-title .failed').innerText(), /失败/)
  await capture('forced-failed')
  await click('重试生成报告')
  await ready()
  await step('advance')
  await page.locator('.question.review').waitFor()
  await page.emulateMedia({ forcedColors: 'none' })
  await screens('approval', ['.review .confirm', '.review .reject', '.write-space textarea'])
  await click('批准在原会话修复')
  await ready()
  await step('advance')
  await click('拒绝')
  await page.emulateMedia({ forcedColors: 'active' })
  await page.locator('.test-state.notRun').waitFor()
  assert.match(await page.locator('.test-state.notRun').innerText(), /未运行/)
  await capture('forced-not-run')
  writeFileSync(join(output, 'display.json'), JSON.stringify(metrics, null, 2) + '\n')
  console.log('Completed', metrics.length, 'viewport checks with emulated input and display scale.')
}

// Shared WebView input protocol. This does not invoke a physical Windows IME.
export async function composeTwoLines({ page, cdp, snapshot, capture }) {
  const draft = page.getByRole('textbox', { name: '任务草稿' })
  await draft.focus()
  await cdp.send('Input.imeSetComposition', { text: '登录', selectionStart: 2, selectionEnd: 2 })
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 229,
  })
  await cdp.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 229,
  })
  await cdp.send('Input.insertText', { text: '登录' })
  assert.equal(await draft.inputValue(), '登录')
  const sessionsAfterComposition = (await snapshot()).snapshot.sessions.length
  assert.equal(sessionsAfterComposition, 0)
  await capture?.('ime-committed')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.insertText('检查账号关联')
  await capture?.('ime-two-lines')
  await page.keyboard.down('Enter')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await page.locator('.thread-title .running').waitFor()
  const sessions = (await snapshot()).snapshot.sessions
  assert.equal(sessions.length, 1)
  const messages = sessions[0].messages.filter((m) => m.role === 'user').map((m) => m.text)
  assert.deepEqual(messages, ['登录\n检查账号关联'])
  const queued = sessions[0].queue?.length ?? 0
  assert.equal(queued, 0)
  await capture?.('ime-sent')
  return {
    method: 'CDP composition and key events',
    sessionsAfterComposition,
    messages: messages.length,
    lines: messages[0].split('\n').length,
    queued,
  }
}

export async function visibleControls(page, name, selectors, width, height) {
  const boxes = {}
  for (const selector of ['.titlebar .mock', ...selectors]) {
    const node = page.locator(selector).first()
    await node.waitFor()
    const box = await node.boundingBox()
    assert(
      box &&
        box.width > 1 &&
        box.height > 1 &&
        box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.width <= width + 0.5 &&
        box.y + box.height <= height + 0.5,
      name + ' ' + selector + ' ' + JSON.stringify(box),
    )
    assert(
      await node.evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect()
        const top = document.elementFromPoint(x + width / 2, y + height / 2)
        return el.contains(top)
      }),
      name + ' covered: ' + selector,
    )
    boxes[selector] = box
  }

  return boxes
}

export async function wheelBounds(page, width, height, capture) {
  const hub = page.getByRole('button', { name: '会话操作' })
  const center = (b) => [b.x + b.width / 2, b.y + b.height / 2]
  const before = await hub.boundingBox()
  const card = await page.locator('.conversation article .question').boundingBox()
  const composer = await page.locator('.write-space .composer').boundingBox()
  assert(before && card && composer)
  assert(before.x >= card.x + card.width, 'Closed wheel overlaps the decision card')
  assert(before.x + before.width <= width && before.y + before.height <= height)
  await hub.hover()
  const disc = page.locator('.wheel-disc')
  await disc.waitFor()
  const opened = await hub.boundingBox()
  const menu = await disc.boundingBox()
  assert(opened && menu)
  assert.deepEqual(center(before), center(opened))
  assert(
    menu.x >= 0 && menu.y >= 0 && menu.x + menu.width <= width && menu.y + menu.height <= height,
  )
  assert.deepEqual(await page.locator('.write-space .composer').boundingBox(), composer)
  assert.deepEqual(await page.locator('.conversation article .question').boundingBox(), card)
  await capture?.('wheel-small', true)
  await page.mouse.move(1, 1)
  await disc.waitFor({ state: 'hidden' })
  return { card, composer, before, opened, menu }
}
