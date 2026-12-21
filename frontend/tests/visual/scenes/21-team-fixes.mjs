import assert from 'node:assert/strict'

export const ids = ['30A', '30B']

// Send to the existing lead only. Keep the team draft and worktree list intact.
export default async function run({ page, open, shot }) {
  await open('argus-modes.html#team')
  const button = (name) => page.getByRole('button', { name, exact: true })
  const editor = page.getByLabel('给团队主控发消息')
  const draft = '请再检查一下登录回调的异常路径。'
  await editor.fill(draft)
  assert.equal(await page.locator('.team-inspect .diff-actions').count(), 0)
  await button('提交代码').click()
  const panel = page.getByRole('dialog', { name: '提交代码' })
  await panel.waitFor()
  assert.match(await panel.innerText(), /Orbit Web/)
  assert.match(await panel.innerText(), /Codex 主控/)
  assert.match(await panel.innerText(), /5 个文件改动/)
  await button('git mr').click()
  await panel.getByRole('switch', { name: '提交前同步目标分支' }).click()
  assert.equal(await panel.getByRole('combobox').inputValue(), 'develop')
  await shot('30A')
  await button('预览提示词').click()
  const prompt = await panel.locator('.qa-prompt-text').innerText()
  assert.match(prompt, /当前分支为 main/)
  assert.match(prompt, /origin\/develop.*rebase/)
  assert.match(prompt, /git mr.*develop/)
  await button('保存并发送').click()
  const log = page.getByRole('log', { name: '主控会话' })
  await log.locator('.qa-receipt').waitFor()
  assert.equal(await log.locator('.qa-prompt > div').textContent(), prompt)
  assert.match(await log.innerText(), /Codex/)
  assert.match(await log.innerText(), /未执行 Git 命令/)
  assert.equal(await editor.inputValue(), draft)
  assert.equal(await page.locator('.team-inspect .ft').count(), 5)
  await shot('30B')
}
