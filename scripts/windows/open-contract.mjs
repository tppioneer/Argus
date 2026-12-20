// Headless Wails call-contract test. Real applications and sample sites stay closed.
import assert from 'node:assert/strict'
import { withBrowser, createScene } from '../../frontend/tests/browser.mjs'
const service = 'argus.local/desktop/internal/openwith.Service.'
await withBrowser(async (env) => {
  const { page, open, context, errors } = await createScene(env)
  try {
    page.setDefaultTimeout(6000)
    await page.addInitScript(() => {
      window.calls = []
      window.wails = {
        Call: {
          ByName: async (method, ...args) => {
            if (method === 'argus.local/desktop/internal/openwith.Service.Available')
              return window.installed ?? ['chrome', 'vscode']
            window.calls.push([method, ...args])
            if (args[0].endsWith('missing.md')) throw new Error('missing_file')
          },
        },
      }
    })
    await page.route('**/argus-workbench.html*', async (route) => {
      const response = await route.fetch()
      const body = (await response.text()).replace(
        '<head>',
        `<head><script>document.documentElement.dataset.host='wails'</script>`,
      )
      await route.fulfill({ response, body })
    })
    await open('argus-workbench.html#reply')
    const btn = (name) => page.getByRole('button', { name, exact: true })
    const calls = () => page.evaluate(() => window.calls)
    const testURL = 'https://example.org/start?q=1&b=2#section'
    const md = String.raw`C:\Temp\文档资料.md`
    const ps = String.raw`D:\Work\check.ps1`
    const field = page.locator('.composer textarea')
    await page.locator('.rr-art').waitFor()
    await field.fill('只发链接就好')
    await field.press('Enter')
    await btn('首屏复测.md').click()
    await btn('127.0.0.1:5173').click()
    await btn('check-lcp.ps1').click()
    await page.getByLabel('代码预览').getByText('PowerShell', { exact: true }).waitFor()
    await btn('关闭代码预览').click()
    assert.deepEqual(await calls(), [])
    // A regular Agent response and pasted targets, persisted across sessions.
    await page.evaluate(
      ([md, ps, url]) => {
        const key = 'argus-v2-focus-chats'
        const data = JSON.parse(localStorage.getItem(key))
        data
          .find((s) => s.id === 's1')
          .messages.push(
            {
              role: 'a',
              text: '[文档](<' + md + '>) 和 ' + ps + '，参考 ' + url + ' 以及 localhost:3210。',
            },
            { role: 'u', text: 'C:\\Temp\\missing.md' },
          )
        localStorage.setItem(key, JSON.stringify(data))
      },
      [md, ps, testURL],
    )
    await open('argus-workbench.html#reply')
    await btn('文档').hover()
    assert.deepEqual(await calls(), [])
    await btn('文档').click()
    await btn(testURL).click()
    // A bare path without a source snapshot cannot invoke the OS or read a file.
    await btn('check.ps1').click()
    assert.equal(await page.getByLabel('代码预览').count(), 0)
    await btn('设置').click()
    await page.getByLabel('网页链接', { exact: true }).selectOption('chrome')
    await page.getByLabel('Markdown 文档', { exact: true }).selectOption('vscode')
    await page.getByRole('dialog').getByRole('button', { name: '完成', exact: true }).click()
    await btn('文档').click()
    await btn(testURL).click()
    await btn('localhost:3210').click()
    await btn('missing.md').click()
    await page.locator('.toast').filter({ hasText: '找不到文件' }).waitFor()
    assert.deepEqual(
      await calls(),
      [
        [md, 'system'],
        [testURL, 'system'],
        [md, 'vscode'],
        [testURL, 'chrome'],
        ['http://localhost:3210', 'chrome'],
        ['C:\\Temp\\missing.md', 'vscode'],
      ].map((args) => [service + 'Open', ...args]),
    )
    assert.equal(await page.locator('dialog[open]').count(), 0)
    await open('argus-workbench.html#reply')
    await page.evaluate(() => {
      window.installed = ['chrome']
    })
    await btn('设置').click()
    const editor = page.getByLabel('Markdown 文档', { exact: true })
    const browser = page.getByLabel('网页链接', { exact: true })
    await editor.locator('option[value="vscode"]:disabled').waitFor({ state: 'attached' })
    assert.equal(await editor.inputValue(), 'vscode')
    assert.equal(await browser.inputValue(), 'chrome')
    assert.equal(await browser.locator('option[value="chrome"]').isEnabled(), true)
    await editor.selectOption('system')
    await page.getByRole('dialog').getByRole('button', { name: '完成', exact: true }).click()
    await btn('文档').click()
    await btn(testURL).click()
    assert.deepEqual(await calls(), [
      [service + 'Open', md, 'system'],
      [service + 'Open', testURL, 'chrome'],
    ])
    assert.equal(context.pages().length, 1)
    assert.deepEqual(errors, [])
    console.log(
      'PASS Wails handoff: explicit clicks only, Windows defaults, Chrome, VS Code, IP, missing files, isolated fixtures',
    )
  } finally {
    await context.close()
  }
})
