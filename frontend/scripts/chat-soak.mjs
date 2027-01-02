// Called only from the Windows capture host on a disposable Actions desktop.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { checkLongConversations, seedLongConversations } from './long-conversation.mjs'
import { startSession } from './project-create.mjs'
import { compare } from './soak-comparison.mjs'
import { external, minimise, report, summarize, watch } from './soak-metrics.mjs'

const comparison = !!process.env.ARGUS_SOAK_CASE
const minute = 60_000
const service = 'argus.local/desktop/internal/'
const call = (page, method, ...args) =>
  page.evaluate(
    ([name, params]) => window.wails.Call.ByName(name, ...params),
    [service + method, args],
  )
const live = (page, method, ...args) => call(page, 'live.Service.' + method, ...args)
const control = (page, mode) => call(page, 'performance.Service.Control', mode)
const sleepUntil = (t) => delay(Math.max(0, t - performance.now()))
const label = (n) => '验收完成编号' + String(n).padStart(4, '0')

async function respond(res, n) {
  const text =
    (n === 1
      ? '~~~ts\n' + 'const status = "ready";\n'.repeat(3600) + '~~~\n\n'
      : '**核对通过**\n\n- 检查分页\n- 更新缓存\n\n|项目|状态|\n|---|---|\n|检查|完成|\n\n') +
    label(n)
  const message = { id: 'msg_' + n, type: 'message', role: 'assistant', content: [] }
  const response = { id: 'resp_' + n, status: 'in_progress', output: [] }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  const emit = (type, fields) =>
    res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...fields }) + '\n\n')
  emit('response.created', { response })
  emit('response.output_item.added', { item: message, output_index: 0 })
  const step = n === 1 ? 1080 : 12
  for (let i = 0; i < text.length; i += step) {
    if (res.destroyed) return
    emit('response.output_text.delta', {
      delta: text.slice(i, i + step),
      output_index: 0,
      content_index: 0,
      item_id: message.id,
    })
    await delay(35)
  }
  message.content = [{ type: 'output_text', text }]
  emit('response.output_item.done', { item: message, output_index: 0 })
  emit('response.completed', { response: { ...response, status: 'completed', output: [message] } })
  res.end()
}

async function boot(home) {
  const dir = mkdtempSync(join(process.env.RUNNER_TEMP, 'SoakCodex-'))
  assert.equal(process.env.ARGUS_TEST_VERSION, '0.179.0')
  process.env.CODEX_INSTALL_DIR = dirname(process.env.ARGUS_TEST_CODEX)
  process.env.CODEX_HOME = dir
  delete process.env.OPENAI_API_KEY
  delete process.env.CODEX_API_KEY
  const source = join(dir, 'sessions')
  mkdirSync(source)
  seedLongConversations(source, join(home, 'Long'))
  seedLongConversations(source, join(home, 'Short'), [1])
  execFileSync(resolve('../build/capture/soakfixture.exe'), [], {
    env: { ...process.env, USERPROFILE: home },
  })
  let calls = 0
  const server = createServer(async (req, res) => {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    if (!req.url.endsWith('/responses')) {
      res.writeHead(404)
      res.end()
      return
    }
    // Request counts include auxiliary operations. Identify a synthetic turn
    // by the last user marker so transport retries cannot renumber a reply.
    const ids = [
      ...Buffer.concat(chunks)
        .toString()
        .matchAll(/ARGUS_SOAK_TURN_(\d+)/g),
    ]
    const turn = Number(ids.at(-1)?.[1] || 0)
    console.log('Provider', ++calls, 'turn', turn)
    await respond(res, turn)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  writeFileSync(
    join(dir, 'config.toml'),
    `model = "gpt-5.4"
model_provider = "argus"
[model_providers.argus]
name = "Argus"
base_url = "http://127.0.0.1:${server.address().port}/v1"
wire_api = "responses"
`,
  )
  return server
}

async function send(page, n) {
  const input = page.getByRole('textbox', { name: 'Codex 消息', exact: true })
  const reader = page.locator('.live-reader')
  const prompt = 'ARGUS_SOAK_TURN_' + n
  try {
    await input.fill(prompt)
    await page.locator('button.send[aria-label="发送"]:enabled').waitFor()
    assert.equal(await input.inputValue(), prompt)
    await input.press('Enter')
    await reader
      .locator('[data-role=user]')
      .getByText(prompt, { exact: true })
      .last()
      .waitFor({ timeout: 15000 })
    if (n === 1) await reader.locator('pre code').first().waitFor({ timeout: 60000 })
    await reader.getByText(label(n), { exact: true }).last().waitFor({ timeout: 60000 })
    await page.locator('.live-bar[data-state="ready"]').waitFor()
    console.log('Visible receipt', n)
  } catch (err) {
    const sessions = (await live(page, 'Snapshot')).Sessions
    const active = sessions.find((s) => !s.Imported)
    const msgs = active?.Messages ?? []
    console.log(
      'Turn diagnostic',
      JSON.stringify({
        n,
        users: msgs.filter((x) => x.Role === 'user').length,
        answers: msgs.filter((x) => x.Role === 'assistant').length,
        submitted: msgs.some((x) => x.Text === prompt),
        received: msgs.some((x) => x.Text?.includes(label(n))),
        ready: active?.State === 'ready',
        notice: !!active?.Notice,
        pending: active?.Decisions?.length,
        draft: (await input.inputValue().catch(() => '')).length,
        visible: await reader.locator('[data-question]').count(),
        jump: await page.locator('.back-latest').isVisible(),
      }),
    )
    throw err
  }
  if (n === 1)
    assert(
      await reader
        .locator('pre code')
        .first()
        .evaluate((x) => x.textContent.length > 85000),
    )
}

async function typeSample(page) {
  const input = page.getByRole('textbox', { name: 'Codex 消息', exact: true })
  await input.focus()
  await input.evaluate((el) => {
    window.afterKey = new Promise((resolve) =>
      el.addEventListener(
        'input',
        (e) => {
          requestAnimationFrame(() =>
            requestAnimationFrame(() => resolve(performance.now() - e.timeStamp)),
          )
        },
        { once: true },
      ),
    )
  })
  await input.press('x')
  const ms = await page.evaluate(() => window.afterKey)
  assert.equal(await input.inputValue(), 'x')
  await input.fill('')
  return Math.round(ms)
}

async function exercise(page, info, iteration, groups) {
  const histories = (await live(page, 'Snapshot')).Sessions
  const session = (n) => histories.find((s) => s.Thread === 'argus-performance-' + n)
  assert.notEqual(session(1).ProjectID, session(1000).ProjectID)
  const row = (id) => page.locator('.thread[data-record="' + id + '"]').first()
  const reader = page.locator('.live-reader')
  const openHistory = async (n) => {
    const t = performance.now()
    await row(session(n).ID).click()
    await reader.getByText('分页验证 ' + n + ' 第 ' + n + ' 轮', { exact: true }).waitFor()
    assert((await reader.locator('[data-question]').count()) <= 16)
    return Math.round(performance.now() - t)
  }
  if (iteration === 4) {
    await live(page, 'OrganizeSession', session(1).ID, 'pin', '')
    await checkLongConversations(page, info.home, histories)
  }
  const sample = comparison ? async () => {} : await watch(page, info, iteration)
  await openHistory(1000)
  await control(page, 'detail')
  await sample('detail', 'long')
  if (iteration <= 3) {
    await openHistory(1)
    console.log('Idle round', iteration, 'starting')
    const start = performance.now()
    for (let i = 1; i <= 10; i++) {
      await sleepUntil(start + i * 30000 + 25)
      await sample('detail', 'idle')
    }
    assert(performance.now() - start >= 5 * minute - 5)
    groups.push(
      summarize('idle' + iteration, (r) => r.iteration === iteration && r.phase === 'idle'),
    )
    await openHistory(1000)
    await sample('detail', 'reopened')
    return
  }
  if (!comparison) {
    console.log('Minimise and restore')
    minimise(info.pid)
  }
  await openHistory(1)
  await sample('detail', 'restored')
  await openHistory(1000)
  await startSession(page)
  console.log('Long streamed turn')
  await send(page, 1)
  const thread = (await live(page, 'Snapshot')).Sessions.find(
    (s) => !s.Imported && s.Messages?.some((m) => m.Text?.includes(label(1))),
  )
  assert(thread?.ID, 'Live conversation was not recorded')
  await live(page, 'OrganizeSession', thread.ID, 'pin', '')
  await row(thread.ID).waitFor()
  await sample('detail', 'streamed')
  // Exercise the first moving window before the timed intervals.
  for (let n = 2; n <= 20; n++) {
    await openHistory(1000)
    await openHistory(1)
    await row(thread.ID).click()
    await reader
      .getByText(label(n - 1), { exact: true })
      .last()
      .waitFor()
    await send(page, n)
  }
  let turns = 20
  const trip = async (j) => {
    const count = [1000, 500, 100, 1000][j % 4]
    const switchMS = await openHistory(count)
    if (j % 5 === 0) {
      await page.locator('.question-ticks').click()
      await page.locator('.question-panel button').nth(4).click()
      await reader.getByText('分页验证 ' + count + ' 第 5 轮', { exact: true }).waitFor()
      await page.locator('.back-latest').click()
      await reader
        .getByText('分页验证 ' + count + ' 第 ' + count + ' 轮', { exact: true })
        .waitFor()
    }
    await openHistory(1)
    await row(thread.ID).click()
    await reader.getByText(label(turns), { exact: true }).last().waitFor()
    if (j % 5 === 0) await send(page, ++turns)
    const inputMS = await typeSample(page)
    return { count, switchMS, inputMS }
  }
  if (comparison) {
    await control(page, 'normal')
    const ids = Object.fromEntries([1, 100, 500, 1000].map((n) => [n, session(n).ID]))
    await compare(page, info, { ...ids, live: thread.ID }, turns, async (rounds, period, start) => {
      for (let i = 0; i < rounds; i++) {
        await sleepUntil(start + i * period)
        await trip(i)
      }
      return turns
    })
    return
  }
  const start = performance.now()
  // Each ten-minute interval has the same 20 round trips. Balance order across blocks.
  const order = [
    'off',
    'normal',
    'detail',
    'normal',
    'detail',
    'off',
    'detail',
    'off',
    'normal',
    'off',
    'normal',
    'detail',
  ]
  for (const [interval, mode] of order.entries()) {
    const phaseStart = performance.now()
    if (mode !== 'off') await control(page, 'enable')
    const t = performance.now()
    const status = await control(page, mode === 'off' ? 'disable' : mode)
    const controlMS = Math.round(performance.now() - t)
    assert.equal(status.Enabled, mode !== 'off')
    const block = Math.floor(interval / 3)
    console.log('Interval', interval + 1, mode, 'controlMS', controlMS)
    await sample(mode, 'transition', { interval, block, controlMS })
    for (let j = 0; j < 20; j++) {
      await sleepUntil(phaseStart + j * 30000)
      const { count, switchMS, inputMS } = await trip(j)
      const result = await sample(mode, 'active', {
        interval,
        block,
        switchMS,
        inputMS,
        history: count,
      })
      assert(result.mounted > 0 && result.mounted <= 32)
    }
    await sleepUntil(phaseStart + 10 * minute + 25)
    // Sampling during a transition can capture the prior projection. Verify
    // cache release separately after 30 seconds at rest, on the current turn.
    if (mode !== 'off') {
      await control(page, mode)
      const settled = await sample(mode, 'settled', { interval, block })
      console.log('Settled', interval, settled.cached, settled.loaded, settled.probeAgeSec)
      assert(settled.cached === 0 && settled.loaded === turns * 2 && settled.probeAgeSec < 10)
    }
    summarize('interval' + interval, (r) => r.interval === interval && r.phase === 'active')
  }
  const duration = Math.floor((performance.now() - start) / 1000)
  await control(page, 'enable')
  await control(page, 'normal')
  await openHistory(1000)
  await openHistory(1)
  await sample('normal', 'finish')
  const idle = async (phase, count) => {
    const t = performance.now()
    for (let i = 1; i <= count; i++) {
      await sleepUntil(t + i * 30000)
      external(info.pid, phase, i)
    }
  }
  await idle('attachedIdle', 20)
  const restored = await info.disconnected(() => idle('disconnectedIdle', 10))
  await restored.locator('.live-reader').getByText('分页验证 1 第 1 轮', { exact: true }).waitFor()
  return { duration, turns, version: info.version }
}

export async function chatSoak(run, home) {
  const server = await boot(home)
  const groups = []
  try {
    let result
    for (const i of comparison ? [4] : [4, 1, 2, 3]) {
      await run(async (page, click, capture, info) => {
        page.setDefaultTimeout(30000)
        if (i === 4) {
          await page
            .locator('.detected-agents .sc-first-row')
            .filter({ hasText: 'Codex' })
            .waitFor()
          await click('下一步')
          await page.getByRole('dialog', { name: '选择要同步的项目' }).waitFor()
          await click('暂时跳过')
        }
        await page.locator('aside .project-row').first().waitFor()
        const main = await exercise(page, info, i, groups)
        if (main) result = main
      })
    }
    if (!comparison) report(result.duration, result.turns, result.version, groups)
  } finally {
    server.close()
    server.closeAllConnections()
  }
}
