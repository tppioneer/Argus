// The same main-world driver runs with and without an attached debugger.
// Stay inside the isolated WebView. Do not invoke host APIs from this loop.
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { comparisonReport, external } from './soak-metrics.mjs'

function install({ ids, growing, rounds, period, warm }) {
  const run = (window.argusComparison = { rounds: 0, turns: warm, step: 'start' })
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const find = (selector) => document.querySelector(selector)
  async function until(step, check) {
    run.step = step
    const deadline = performance.now() + 15000
    while (performance.now() < deadline) {
      const result = check()
      if (result) return result
      await sleep(40)
    }
    throw Error(step)
  }
  async function open(key, text) {
    const item = await until('row', () =>
      find('.thread[data-record="' + CSS.escape(ids[key]) + '"]'),
    )
    item.click()
    await visible(text)
  }
  const visible = (text) =>
    until('visible', () => find('.live-reader .live-stream')?.textContent.includes(text))
  const question = (n, i) => '分页验证 ' + n + ' 第 ' + i + ' 轮'
  const receipt = (n) => '验收完成编号' + String(n).padStart(4, '0')
  async function edit(value) {
    const input = await until('input', () =>
      find('textarea[aria-label="Codex 消息"]:not([readonly])'),
    )
    input.focus()
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await sleep(50)
    if (input.value !== value) throw Error('edit')
  }
  async function exercise() {
    const start = performance.now()
    for (let j = 0; j < rounds; j++) {
      await sleep(Math.max(0, start + period * j - performance.now()))
      const count = [1000, 500, 100, 1000][j % 4]
      await open(count, question(count, count))
      if (j % 5 === 0) {
        ;(await until('timeline', () => find('.question-ticks'))).click()
        ;(await until('jump', () => find('.question-panel button:nth-child(5)'))).click()
        await visible(question(count, 5))
        ;(await until('latest', () => find('.back-latest'))).click()
        await visible(question(count, count))
      }
      await open(1, question(1, 1))
      await open('live', receipt(run.turns))
      if (growing && j % 5 === 0) {
        await edit('ARGUS_SOAK_TURN_' + (run.turns + 1))
        ;(await until('send', () => find('button.send[aria-label="发送"]:enabled'))).click()
        await visible(receipt(++run.turns))
        await until('ready', () => find('.live-bar[data-state="ready"]'))
      }
      await edit('x')
      await edit('')
      run.rounds++
    }
    run.step = 'done'
  }
  setTimeout(
    () =>
      exercise().catch(() => {
        run.failed = true
      }),
    4000,
  )
}

export async function compare(page, info, ids, warm, drive) {
  const variant = process.env.ARGUS_SOAK_CASE
  const paired = variant.startsWith('paired-')
  const growing = paired || variant.startsWith('growing') || variant === 'driver'
  const rounds = paired ? 240 : 60
  const period = paired ? 30000 : 5000
  const take = (phase, i) => external(info.pid, phase, i)
  take('before', 0)
  const start = performance.now()
  const wait = (offset) => delay(Math.max(0, start + offset - performance.now()))
  const duration = rounds * period
  const measure = async () => {
    for (let i = 1; i <= (paired ? rounds : 20); i++) {
      await wait(4000 + (paired ? period * i - 5000 : (duration * i) / 20))
      take('exercise', i)
    }
    for (let i = 1; i <= (paired ? 20 : 4); i++) {
      await wait(4000 + duration + i * (paired ? 30000 : 15000))
      take('after', i)
    }
  }
  let result
  if (variant === 'driver') {
    const [turns] = await Promise.all([drive(rounds, period, start + 4000), measure()])
    result = { rounds, turns, step: 'done' }
  } else {
    await page.evaluate(install, { ids, growing, rounds, period, warm })
    if (variant.endsWith('-off')) page = await info.disconnected(measure)
    else await measure()
    result = await page.evaluate(() => window.argusComparison)
  }
  console.log('Comparison completed', variant, result)
  assert.deepEqual(result, { rounds, turns: warm + (growing ? rounds / 5 : 0), step: 'done' })
  comparisonReport(info.version, rounds, result.turns)
}
