// Saving keeps the current settings page. Returning is a separate action.
export async function finishSettings(page) {
  const center = page.getByRole('region', { name: '设置', exact: true })
  const save = center.getByRole('button', { name: '完成', exact: true })
  if (await save.isVisible()) {
    await save.click()
    await save.waitFor({ state: 'hidden' })
  }
  await center.getByRole('button', { name: '返回工作区', exact: true }).click()
  await center.waitFor({ state: 'hidden' })
}
