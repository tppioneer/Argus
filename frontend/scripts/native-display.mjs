import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { checkpoint } from './desktop-journey.mjs'
import { composeTwoLines, visibleControls, wheelBounds } from './display-journey.mjs'

// Each resize targets only this walkthrough's capture host. Never use a viewport override here.
export async function nativeDisplay(run) {
  await run(async (page, click, capture, { pid, evidence, version, home }) => {
    const cdp = await page.context().newCDPSession(page)
    const ready = () => page.locator('.window[aria-busy=false]').waitFor()
    const record = { webView2: version, input: null, measurements: [], skipped: [] }
    const save = () =>
      writeFileSync(join(evidence, 'native.json'), JSON.stringify(record, null, 2) + '\n')
    const scale = await page.evaluate(() => devicePixelRatio)
    const cases =
      scale === 1
        ? [
            [1340, 836],
            [1280, 720],
            [1000, 600],
          ]
        : [[1340, 836]]
    async function screens(scene, selectors) {
      await ready()
      const start = record.measurements.length
      for (const [width, height] of cases) {
        const native = JSON.parse(
          execFileSync(
            'pwsh',
            [
              '-NoProfile',
              '-NonInteractive',
              '-File',
              resolve('../scripts/windows/measure-client.ps1'),
              '-ProcessId',
              String(pid),
              '-Width',
              String(width),
              '-Height',
              String(height),
            ],
            { encoding: 'utf8', timeout: 25000 },
          ),
        )
        const row = { scene, width, height, native }
        console.log('Win32', JSON.stringify(row))
        if (!native.supported) {
          record.skipped.push({
            scene,
            width,
            height,
            work: native.work,
            reason: 'Desktop work area too small',
          })
          save()
          continue
        }
        record.measurements.push(row)
        save()
        assert(native.fits)
        assert.equal(native.dpi, scale * 96)
        assert.deepEqual(
          native.physical,
          [width, height].map((v) => Math.round(v * scale)),
        )
        assert.deepEqual(native.win32Client, [
          native.physical[0],
          native.physical[1] + native.paddingBottom,
        ])
        await page.waitForFunction(
          ([w, h, dpr]) => innerWidth === w && innerHeight === h && devicePixelRatio === dpr,
          [width, height, scale],
        )
        await page.mouse.move(1, 1)
        await page.evaluate(async () => {
          await document.fonts.ready
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          )
        })
        await page.waitForTimeout(350)
        row.webView = await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])
        row.filename = scene + '-' + width + 'x' + height + '-' + Math.round(scale * 100) + '.png'
        const png = Buffer.from(
          (await cdp.send('Page.captureScreenshot', { format: 'png' })).data,
          'base64',
        )
        row.png = [png.readUInt32BE(16), png.readUInt32BE(20)]
        writeFileSync(join(evidence, row.filename), png)
        save()
        assert.deepEqual(row.png, native.physical)
        row.boxes = await visibleControls(page, scene, selectors, width, height)
        if (scene === 'conversation' || scene === 'approval') {
          row.wheel = await wheelBounds(
            page,
            width,
            height,
            scene === 'conversation' && width === 1000 ? capture : undefined,
          )
        }
        save()
      }
      assert(record.measurements.length > start, 'No supported client size for ' + scene)
    }
    if (!(await page.locator('.scan').isVisible())) await click('重新检测')
    await page.locator('.agent-card').waitFor()
    await click('连接 Codex')
    await page.getByText('初始化完成，已接入 1 个 Agent').waitFor()
    await click('打开本地项目')
    await page.getByRole('dialog').getByText('D:\\Projects\\orbit-web', { exact: true }).click()
    await page.locator('.project-page').waitFor()
    await screens('project', ['.project-page header .primary', '.empty .link'])
    await page.locator('.project-page header .primary').click()
    await ready()
    record.input = await composeTwoLines({
      page,
      cdp,
      capture,
      snapshot: async () => ({ snapshot: await checkpoint(page) }),
    })
    save()
    await page.locator('.thread-title .waiting').waitFor()
    // Compare the independent device reader to the same committed two-line message.
    await ready()
    record.storedInput = JSON.parse(
      execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-File', resolve('../scripts/windows/confirm-sample.ps1')],
        { encoding: 'utf8', timeout: 25000, env: { ...process.env, ARGUS_TEST_HOME: home } },
      ),
    )
    save()
    assert.deepEqual(record.storedInput, {
      sessions: 1,
      messages: record.input.messages,
      queued: record.input.queued,
      matchesTwoLines: true,
    })
    await page.getByRole('radio').first().check()
    await screens('conversation', ['.question .confirm', '.write-space textarea'])
    await page.locator('nav button').filter({ hasText: '待处理' }).click()
    await page.locator('.inbox-row').first().click()
    await screens('inbox', ['.inbox-content .confirm', '.inbox-view header button'])
    await page.keyboard.press('Escape')
    await click('确认选择')
    await click('生成分析报告')
    await page.locator('.question.review').waitFor()
    await screens('approval', ['.review .confirm', '.review .reject', '.write-space textarea'])
    console.log('Native WebView2 checks complete', record.measurements.length, 'scale', scale)
  })
  await verifyStartup(run)
}

// Read the native window before any resize or drag on each relaunch. Keep
// all writes in the walkthrough's disposable Windows user profile.
async function verifyStartup(run) {
  const sample = async (page, scene) => {
    const row = await page.evaluate(async () => {
      const w = window.wails.Window
      const screen = await w.GetScreen()
      return {
        ...(await w.Position()),
        ...(await w.Size()),
        maximised: await w.IsMaximised(),
        screen: screen.ID,
        work: screen.WorkArea,
      }
    })
    console.log('Window placement', scene, JSON.stringify(row))
    return row
  }
  const setMode = (page, open) =>
    page.evaluate(async (mode) => {
      const api = 'argus.local/desktop/internal/storage.LocalData.'
      const call = window.wails.Call
      const settings = await call.ByName(api + 'LoadDisplay')
      await call.ByName(api + 'SaveDisplay', { ...settings, open: mode, width: 1120, height: 680 })
    }, open)
  const closeTo = (actual, expected, tolerance = 2) =>
    assert(Math.abs(actual - expected) <= tolerance, 'placement ' + actual + ' vs ' + expected)
  const checkMax = (row) => {
    assert(row.maximised)
    // Native maximised frames can extend past the work area by the resize border.
    closeTo(row.x, row.work.X, 18)
    closeTo(row.y, row.work.Y, 18)
    closeTo(row.x + row.width, row.work.X + row.work.Width, 18)
    closeTo(row.y + row.height, row.work.Y + row.work.Height, 18)
  }
  let normal
  function checkNormal(row) {
    assert(!row.maximised)
    assert.equal(row.screen, normal.screen)
    for (const k of ['x', 'y', 'width', 'height']) closeTo(row[k], normal[k])
  }
  await run(async (page) => {
    await setMode(page, 'last')
    await page.evaluate(async () => {
      const w = window.wails.Window
      const area = (await w.GetScreen()).WorkArea
      const width = Math.min(1060, area.Width), height = Math.min(646, area.Height)
      await w.SetSize(width, height)
      await w.SetPosition(area.X + Math.min(57, area.Width - width), area.Y + Math.min(33, area.Height - height))
    })
    normal = await sample(page, 'before close')
  })
  await run(async (page, click) => {
    checkNormal(await sample(page, 'reopen normal'))
    const blank = page.locator('.titlebar .crumbs:visible').first()
    const doubleClick = async () => {
      const point = await blank.evaluate((el) => {
        const box = el.getBoundingClientRect()
        const y = box.top + box.height / 2
        for (let x = box.right - 8; x > box.left; x -= 8)
          if (document.elementFromPoint(x, y) === el) return { x, y }
      })
      assert(point, 'Title bar has draggable space')
      await page.mouse.dblclick(point.x, point.y)
    }
    await doubleClick()
    await page.locator('.caption:visible [aria-label="还原"]').waitFor()
    checkMax(await sample(page, 'double click maximised'))
    await doubleClick()
    await page.locator('.caption:visible [aria-label="最大化"]').waitFor()
    checkNormal(await sample(page, 'double click restored'))
    await click('最大化')
    await page.waitForFunction(() => window.wails.Window.IsMaximised())
    checkMax(await sample(page, 'before maximised close'))
  })
  await run(async (page, click) => {
    checkMax(await sample(page, 'reopen maximised'))
    await click('还原')
    await page.waitForFunction(async () => !(await window.wails.Window.IsMaximised()))
    checkNormal(await sample(page, 'restored'))
    await setMode(page, 'fixed')
  })
  await run(async (page) => {
    const fixed = await sample(page, 'fixed')
    assert(!fixed.maximised)
    closeTo(fixed.width, Math.min(1120, fixed.work.Width))
    closeTo(fixed.height, Math.min(680, fixed.work.Height))
    await setMode(page, 'max')
  })
  await run(async (page) => checkMax(await sample(page, 'max')))
}
