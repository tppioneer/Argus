import assert from 'node:assert/strict'

// This archived enterprise reference must never share a session with the standard preview.
export const ids = ['P08']

export default async function run({ page, open, shot }) {
  // Only the explicit enterprise fixture exposes the policy pane.
  await open('argus-guardrails.html#sensitive')
  await page.getByRole('button', { name: '设置', exact: true }).click()
  const managed = page.getByRole('dialog', { name: '设置', exact: true })
  await managed.getByRole('button', { name: '安全护栏', exact: true }).click()
  assert.equal(await managed.getByRole('switch').count(), 0)
  assert.equal(await managed.locator('.ap-policy .ap-tr:not(.ap-th)').count(), 4)
  await shot('P08')
}
