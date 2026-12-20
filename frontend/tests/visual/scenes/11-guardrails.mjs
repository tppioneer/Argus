import assert from 'node:assert/strict'

// Each reference explicitly opens a protected sample, without changing app configuration.
export const ids = ['S01', 'S02', 'S03', 'S04', 'S05']

export default async function run({ page, open, shot }) {
  const el = (selector) => page.locator(selector)
  await open('argus-guardrails.html#sensitive')
  await el('.gr-models').waitFor()
  assert.equal(await el('.gr-choice:disabled').count(), 2)
  assert.equal(await el('.gr-agents button:disabled').count(), 2)
  assert.match(await el('.dr-estimate').innerText(), /Qwen3-Coder/)
  await shot('S01')

  await open('argus-guardrails.html#allowed')
  await el('.gr-models').waitFor()
  assert.equal(await el('.gr-choice:disabled').count(), 0)
  assert.match(await el('.dr-estimate').innerText(), /GPT-5.4/)
  await shot('S02')

  await open('argus-guardrails.html#policy')
  await el('.gr-rules').waitFor()
  assert.equal(await el('button.gr-tr').count(), 4)
  assert.equal(await el('.gr-yes').count(), 2)
  await shot('S03')

  await open('argus-guardrails.html#blocked')
  await el('.gr-block').waitFor()
  assert.ok(await el('.dr-send').isDisabled())
  assert.match(await el('.gr-block').innerText(), /Nova API/)
  await shot('S04')

  await open('argus-guardrails.html#bot')
  await el('.gr-tasks').waitFor()
  assert.equal(await el('.gr-tline').count(), 3)
  assert.equal(await el('.gr-tasks .external').count(), 1)
  assert.equal(await el('.gr-state.waiting').count(), 1)
  await shot('S05')
}
