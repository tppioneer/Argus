import assert from 'node:assert/strict'

// A Wails window keeps the sidebar and both panels visible at the minimum client size.
export async function teamWindow({ page, open }) {
  await page.route('**/argus-modes.html*', async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replace(
      '<head>',
      "<head><script>document.documentElement.dataset.host='wails';window.wails={Window:{}}</script>",
    )
    await route.fulfill({ response, body })
  })
  await open('argus-modes.html#team')
  const button = (name) => page.getByRole('button', { name, exact: true })
  const editor = page.getByLabel('给团队主控发消息')
  await editor.waitFor()
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [
    [1340, 836],
    [1280, 720],
    [1000, 600],
  ]) {
    await page.setViewportSize({ width, height })
    const issues = await page.evaluate(() => {
      const failures = []
      const bounds = (selector) => document.querySelector(selector).getBoundingClientRect()
      for (const selector of [
        '.team-workspace .topbar',
        '.team-workspace .composer',
        '.team-workspace .buttons',
        '.team-workspace .team-publish',
      ]) {
        const node = document.querySelector(selector)
        const rect = bounds(selector)
        if (
          rect.left < 0 ||
          rect.top < 0 ||
          !rect.width ||
          !rect.height ||
          rect.right > innerWidth ||
          rect.bottom > innerHeight ||
          node.scrollWidth > node.clientWidth + 1
        )
          failures.push(selector)
      }
      if (bounds('.agent-1').right > bounds('.agent-2').left) failures.push('子 Agent 重叠')
      const chat = bounds('.team-workspace .chat')
      if (
        chat.bottom > bounds('.team-workspace .composer').top ||
        chat.right > bounds('.team-inspect').left
      )
        failures.push('对话遮挡')
      if (document.querySelector('.team-inspect .diff-actions, .team-inspect .team-publish'))
        failures.push('文件变更中不应显示底部操作')
      if (Math.abs(bounds('.team-inspect .diff').bottom - bounds('.team-inspect').bottom) > 1)
        failures.push('文件差异没有占满面板')
      return failures
    })
    assert.deepEqual(issues, [], `${width}×${height} 出现裁切或重叠 ${issues}`)
  }

  await button('关闭文件变更').click()
  assert.equal(await page.locator('.team-inspect').count(), 0)
  await button('文件变更').click()
  await editor.fill('补测')
  await editor.press('End')
  await editor.press('Shift+Enter')
  assert.equal(await editor.inputValue(), '补测\n')
  await page.keyboard.insertText('登录取消')
  await editor.press('Enter')
  const log = page.getByRole('log', { name: '主控会话' })
  assert.equal(await log.locator('.bubble').textContent(), '补测\n登录取消')
  assert.equal(await editor.inputValue(), '')

  await editor.fill('保留这条草稿')
  await button('关闭文件变更').click()
  await button('提交代码').click()
  const dialog = page.getByRole('dialog', { name: '提交代码' })
  assert.match(await dialog.innerText(), /Codex 主控/)
  await button('仅保存配置').click()
  assert.equal(await log.locator('.qa-receipt').count(), 0)
  const publish = button('提交并推送')
  await publish.click()
  assert.equal(await log.locator('.qa-receipt').count(), 1)
  assert.match(await log.innerText(), /未执行 Git 命令/)
  await publish.click({ modifiers: ['Control'] })
  await button('取消').click()
  assert.equal(await log.locator('.qa-receipt').count(), 1)
  assert.equal(await editor.inputValue(), '保留这条草稿')
}
