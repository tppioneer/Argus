import assert from 'node:assert/strict'

export const ids = ['C17', 'C18', 'C19', 'C20']

export default async function run({ page, open, shot }) {
  const frame = page.frameLocator('iframe')
  const button = (name, scope = frame) => scope.getByRole('button', { name, exact: true })
  const pane = frame.getByRole('complementary', { name: '代码预览' })
  const preview = async (id, language, content) => {
    await pane.locator('.sp-lang').filter({ hasText: language }).waitFor()
    const lines = pane.locator('.sp-lines')
    assert.match(await lines.innerText(), content)
    assert.equal(await lines.locator('.sp-index').first().innerText(), '1')
    assert.equal(await pane.locator('textarea,input,[contenteditable]').count(), 0)
    assert.ok(await lines.evaluate((node) => node.scrollWidth <= node.clientWidth))
    await shot(id)
  }

  // 从默认登录会话开始，保持右侧文件变更面板打开。
  await open('argus-thread.html')
  await frame.getByText('已查阅 4 个文件', { exact: true }).click()
  await button('src/lib/auth.ts').click()
  await button('文件变更', pane).waitFor()
  await preview('C20', 'TypeScript', /NextAuthOptions/)
  await button('文件变更', pane).click()
  await frame.locator('.changes-top').waitFor()

  await open('argus-thread.html#reply')
  await frame.locator('.rr-plot').waitFor()
  const field = frame.locator('.composer textarea')
  await field.fill('这次涉及哪些代码文件？')
  await field.press('Enter')
  const latest = frame.locator('.conversation .assistant:last-child')
  await button('Hero.tsx', latest).waitFor()
  if (await frame.locator('.th-checkpoint').isVisible()) await button('稍后再看').click()
  await button('Hero.tsx', latest).click()
  await pane.locator('.sp-lines').waitFor()
  await frame.locator('.chat-scroll').evaluate((node) => {
    const sender = node.querySelector('.sender')
    node.scrollTop += sender.getBoundingClientRect().top - node.getBoundingClientRect().top - 9
  })
  await preview('C17', 'TSX', /export function Hero/)
  await button('check-lcp.ps1', latest).click()
  await preview('C18', 'PowerShell', /Get-Median/)
  await button('设置').click()
  await button('深色').click()
  await button('完成').click()
  await frame.locator('html[data-theme=dark]').waitFor()
  await preview('C19', 'PowerShell', /Get-Median/)
}
