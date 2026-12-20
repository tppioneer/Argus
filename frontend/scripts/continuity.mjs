// Independent desktop profile. Only real UI actions produce data in this walkthrough.
import assert from 'node:assert/strict'
import { checkpoint } from './desktop-journey.mjs'

const viewport = { width: 1000, height: 600 }
const ready = (page) => page.locator('.window[aria-busy=false]').waitFor()
const button = (page, name) => page.getByRole('button', { name, exact: true }).first()
const active = (state, id) => state.sessions.find((s) => s.projectId === id)
async function reach(page, locator) {
  await locator.waitFor()
  for (let n = 0; n < 60; n++) {
    if (await locator.evaluate((node) => document.activeElement === node)) return
    await page.keyboard.press('Tab')
  }
  throw Error('Cannot reach with Tab: ' + locator)
}
async function press(page, locator, key = 'Enter') {
  await reach(page, locator)
  await page.keyboard.press(key)
}
async function task(page, path, message) {
  await press(page, page.getByRole('dialog').locator('.list button').filter({ hasText: path }))
  await ready(page)
  await press(page, page.locator('.project-page header .primary'))
  await ready(page)
  await reach(page, page.getByRole('textbox', { name: '任务草稿' }))
  await page.keyboard.insertText(message)
  await page.keyboard.press('Enter')
  await page.locator('.thread-title .running').waitFor()
}
async function editing(page) {
  return page.locator('.conversation').evaluate((root) => {
    const input = root.querySelector('textarea')
    return {
      top: root.querySelector('.reader').scrollTop,
      tool: root.querySelector('details.tool').open,
      text: input.value,
      selection: [input.selectionStart, input.selectionEnd, input.selectionDirection],
    }
  })
}
async function answer(page) {
  await press(page, page.getByRole('radio').first(), 'Space')
  await press(page, button(page, '确认选择'))
  await page.locator('.thread-title .completed').waitFor()
  await ready(page)
}
export async function continuity(run) {
  let both, after
  await run(async (page, click, capture) => {
    await page.setViewportSize(viewport)
    await press(page, button(page, '连接 Codex'))
    await press(page, button(page, '打开本地项目'))
    await task(
      page,
      'D:\\Projects\\orbit-web',
      [
        '检查 GitHub 登录后返回项目页面的流程。',
        '重点关注同邮箱的已有用户。',
        '用户已经有一个本地账号。',
        '登录前正在编辑项目说明。',
        '登录期间保留草稿和滚动位置。',
        '确认用户身份后再关联。',
        '取消授权时应回到之前的页面。',
        '请给出分析和回归建议。',
      ].join('\n'),
    )
    await page.locator('article details.tool').waitFor()
    await press(page, page.locator('details.tool summary'))
    const input = page.getByRole('textbox', { name: '消息草稿' })
    await reach(page, input)
    await page.keyboard.insertText('先看身份验证逻辑，再看草稿恢复。')
    for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowLeft')
    const reader = page.locator('.conversation .reader')
    await reader.evaluate((el) => (el.scrollTop = 65))
    const original = await editing(page)
    assert(original.top > 0 && original.tool && original.selection[1] - original.selection[0] === 5)
    await capture('q01-reading')
    await press(page, button(page, '添加项目'))
    await task(page, 'D:\\Projects\\nova-api', '分析 Nova 登录取消后的回调。')
    await press(page, page.locator('aside .thread').filter({ hasText: '检查 GitHub' }))
    await input.waitFor()
    await ready(page)
    assert.deepEqual(await editing(page), original)
    await input.focus()
    assert.equal(await page.locator('nav b').innerText(), '1')
    await page.locator('nav b').filter({ hasText: '2' }).waitFor()
    assert.deepEqual(await editing(page), original)
    assert(await input.evaluate((el) => el === document.activeElement))
    await press(page, page.locator('nav button').filter({ hasText: '待处理' }))
    await page.locator('.inbox-row').nth(1).waitFor()
    await capture('q01-both')
    await page.keyboard.press('Escape')
    await page.locator('.write-space textarea:focus').waitFor()
    assert.deepEqual(await editing(page), original)
    console.log(
      'Orbit reading offset and draft selection preserved',
      original.top,
      original.selection,
    )
    both = await checkpoint(page)
    assert.equal(both.sessions.length, 2)
    assert.deepEqual(
      both.sessions.map((s) => s.pending?.kind),
      ['question', 'question'],
    )
  })
  await run(async (page, click, capture) => {
    await page.setViewportSize(viewport)
    await page.locator('nav b').filter({ hasText: '2' }).waitFor()
    assert.deepEqual(await checkpoint(page), both)
    assert.equal(await page.locator('.write-space textarea').inputValue(), '')
    await capture('q01-reopened')
    await answer(page)
    after = await checkpoint(page)
    const responses = active(after, 'orbit').messages.filter((m) => m.answer)
    assert.equal(responses.length, 1)
    assert.equal(responses[0].answer.requestId, active(both, 'orbit').pending.requestId)
    assert.equal(active(after, 'orbit').pending, null)
    assert.deepEqual(active(after, 'nova'), active(both, 'nova'))
    assert.equal(await page.locator('nav b').innerText(), '1')
    await capture('q01-one-left')
  })
  await run(async (page, click, capture) => {
    await page.setViewportSize(viewport)
    await page.locator('nav b').filter({ hasText: '1' }).waitFor()
    assert.deepEqual(await checkpoint(page), after)
    await press(page, button(page, '展开 Nova API'))
    await press(page, page.locator('aside .thread').filter({ hasText: '分析 Nova' }))
    await page.locator('article .question').waitFor()
    await answer(page)
    await press(page, button(page, '生成分析报告'))
    await press(page, button(page, '批准在原会话修复'))
    await press(page, button(page, '拒绝'))
    await page.locator('.test-state.notRun').waitFor()
    await ready(page)
    const final = await checkpoint(page)
    assert.deepEqual(active(final, 'orbit'), active(after, 'orbit'))
    const nova = active(final, 'nova')
    assert.equal(nova.verification.status, 'notRun')
    assert.equal(nova.messages.at(-1).decision.value, 'deny')
    assert.equal(nova.messages.filter((m) => m.answer).length, 1)
    assert.equal(final.sessions.filter((s) => s.pending).length, 0)
    await capture('q01-keyboard-denied')
    console.log('Two pending questions restored. Original sessions retained one answer each.')
  })
}
