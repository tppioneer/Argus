// Disposable native walkthrough only. No network or external CLI calls here.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const lengths = [100, 500, 1000]
export function seedLongConversations(source, cwd, counts = lengths) {
  for (const count of counts) {
    const id = 'argus-performance-' + count
    const rows = [{ type: 'session_meta', payload: { id, cwd } }]
    for (let i = 1; i <= count; i++) {
      const message = '分页验证 ' + count + ' 第 ' + i + ' 轮'
      rows.push({type: 'event_msg', payload: {type: 'user_message', message}})
      rows.push({type: 'event_msg', payload: {type: 'agent_message',
        message: '已检查第 ' + i + ' 页。\n\n- 保留筛选条件\n- 更新页码\n\n~~~js\nconst page = ' + i + '\n~~~\n\n|字段|结果|\n|---|---|\n|分页|通过|'}})
    }
    writeFileSync(join(source, 'rollout-' + id + '.jsonl'), rows.map(r => JSON.stringify(r)).join('\n'))
  }
}

export async function checkPageSample(page, profile) {
  const sampling = action => page.evaluate(value =>
    window.wails.Call.ByName('argus.local/desktop/internal/performance.Service.Control', value), action)
  const logDir = join(profile, '.argus', 'log')
  const sample = () => {
    const file = readdirSync(logDir).filter(name => /^performance-\d{8}\.jsonl$/.test(name)).sort().at(-1)
    return JSON.parse(readFileSync(join(logDir, file), 'utf8').trim().split('\n').at(-1))
  }
  await sampling('detail')
  try {
    let row = sample()
    if (!row.Page?.Detail) {
      await page.waitForTimeout(5600)
      row = sample()
    }
    assert(row.Page?.MountedMessages > 0 && row.Page.Detail.Elements > 0)
    assert(row.System?.PhysicalBytes > 0 && row.System.CommitLimitBytes > 0)
    assert.equal(row.Page.CachedMessages, 0)
    const renderer = row.Groups.find(group => group.Role === 'webview-renderer')
    assert(renderer?.PrivateBytes > 0)
    console.log('WebView2 diagnostics', JSON.stringify({
      page: row.Page, privateBytes: renderer.PrivateBytes, gpu: row.WebViewGPU ?? null,
    }))
    return row.Page
  } finally {
    await sampling('normal')
  }
}

export async function checkLongConversations(page, profile, sessions) {
  const reader = page.locator('.live-reader')
  for (const count of lengths) {
    const id = sessions.find(s => s.Thread === 'argus-performance-' + count)?.ID
    assert(id)
    await page.evaluate(id =>
      window.wails.Call.ByName('argus.local/desktop/internal/live.Service.OrganizeSession', id, 'pin', ''), id)
    await page.locator('.thread[data-record="' + id + '"]').first().click()
    await reader.getByText('分页验证 ' + count + ' 第 ' + count + ' 轮', {exact:true}).waitFor()
    assert.equal(await reader.locator('[data-question]').count(), 10)
    const stats = await checkPageSample(page, profile)
    assert.equal(stats.LoadedMessages, 2 * count)
    assert.equal(stats.MountedMessages, 20)
    await reader.evaluate(el => { el.scrollTop = 50 })
    await reader.getByText('分页验证 ' + count + ' 第 ' + (count - 15) + ' 轮', {exact:true}).waitFor()
    assert.equal(await reader.locator('[data-question]').count(), 16)
    await page.locator('.question-ticks').click()
    await page.locator('.question-panel button').nth(4).click()
    await reader.getByText('分页验证 ' + count + ' 第 5 轮', {exact:true}).waitFor()
    await page.locator('.back-latest').click()
    await reader.getByText('分页验证 ' + count + ' 第 ' + count + ' 轮', {exact:true}).waitFor()
  }
}
