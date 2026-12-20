import assert from 'node:assert/strict'

// 从干净的对话开始检查模型管理、设置、深色主题及待处理数量。
export const ids = ['12', '13', '27', '28']

export default async function run({ page, open, shot }) {
  await open('argus-thread.html')
  const f = page.frameLocator('iframe').first()
  const btn = (name) => f.getByRole('button', { name, exact: true })
  await btn('确认选择').waitFor()
  await btn('设置').click()
  await btn('Agent 与模型').click()
  await btn('模型目录').click()
  await shot('12')
  await btn('添加模型').click()
  await f.getByLabel('模型名称', { exact: true }).fill('GLM-5.1')
  await f.getByLabel('服务商', { exact: true }).fill('Z.ai')
  await shot('13')
  await f.locator('.mgr-sheet').getByRole('button', { name: '取消' }).click()
  await btn('常规').click()
  await f.locator('.sheetHead').click()
  await shot('27')
  await btn('深色').click()
  await btn('完成').click()

  await f.locator('.toast').waitFor({ state: 'hidden' })
  await shot('28')
  await btn('后台提醒').click()
  await f.getByRole('menuitem', { name: '随时显示摘要' }).click()
  await btn('现在处理').click()
  await btn('确认并继续').click()
  assert.equal(await f.locator('.th-count').innerText(), '1')
  await btn('仅允许本次').click()
  await f.locator('.th-inbox').waitFor({ state: 'hidden' })
  assert.equal(await f.locator('.th-count').count(), 0)
}
