import assert from 'node:assert/strict'

// Normalize coordinates to the application window, not the simulated desktop.
export async function historyLayout({ page, open }) {
  const measure = async () => {
    await page.locator('.segments').waitFor()
    return page.evaluate(async () => {
      await document.fonts.ready
      const client = document.querySelector('.win').getBoundingClientRect()
      return ['.win', '.search', '.row', '.row[data-id="7"]', '.segments', '.field'].map((s) => {
        const { x, y, width, height } = document.querySelector(s).getBoundingClientRect()
        return [x - client.x, y - client.y, width, height]
      })
    })
  }
  await open('argus-history.html#project')
  const desktop = await measure()
  assert.deepEqual(desktop[0], [0, 0, 1340, 836])
  await page.setViewportSize({ width: 1340, height: 836 })
  await page.evaluate(() => {
    document.documentElement.dataset.host = 'wails'
  })
  assert.deepEqual(await measure(), desktop, 'history layout drifts with host padding')
  await page.setViewportSize({ width: 1000, height: 600 })
  const [, search, row] = await measure()
  assert.ok(search[0] + search[2] <= 1000 && row[0] + row[2] <= 1000)
}
