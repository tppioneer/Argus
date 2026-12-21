import assert from 'node:assert/strict'
import { checkpoint } from './desktop-journey.mjs'

export async function checkCatalog(run) {
  let saved, source
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1340, height: 836 })
    const dialog = page.getByRole('dialog')
    const ready = async () => page.locator('.window[aria-busy=false]').waitFor()
    await page.locator('.tree .thread').first().waitFor()
    source = (await checkpoint(page)).sessions.find((s) => s.pending)
    await click('项目管理')
    await click('新建项目')
    await click('六边形')
    await dialog.getByRole('textbox', { name: '项目名称' }).fill('Slate Desktop')
    const path = 'D:\\Projects\\slate-desktop'
    await dialog.getByRole('textbox', { name: /项目路径/ }).fill(path)
    await capture('catalog-new')
    await click('创建项目')
    await page.locator('.project-page h1').filter({ hasText: 'Slate Desktop' }).waitFor()
    await click('添加项目')
    await dialog.getByText('D:\\Projects\\nova-api', { exact: true }).click()
    await page.locator('.project-page h1').filter({ hasText: 'Nova API' }).waitFor()
    await click('项目管理')
    await click('编辑 Slate Desktop')
    await dialog.getByRole('textbox', { name: '项目名称' }).fill('Slate Windows')
    await click('保存修改')
    await click('从侧栏隐藏 Slate Windows')
    await dialog.getByRole('button', { name: '重新显示 Slate Windows' }).waitFor()
    await ready()
    assert.equal(
      await page.locator('.tree .project-row').filter({ hasText: 'Slate Windows' }).count(),
      0,
    )
    await click('重新显示 Slate Windows')
    await page.locator('.tree .project-row').filter({ hasText: 'Slate Windows' }).waitFor()
    await ready()
    await capture('catalog-projects')
    await click('关闭')
    await click('搜索')
    const input = dialog.getByRole('searchbox', { name: '跨项目搜索' })
    await input.fill('登录')
    await dialog.getByRole('heading', { name: /历史会话/ }).waitFor()
    await capture('catalog-search')
    await input.fill('建议保存登录之前')
    const result = dialog.locator('[data-record="' + source.id + '"]')
    await result.locator('.excerpt').waitFor()
    await capture('catalog-text')
    await result.click()
    await page.locator('article .question').waitFor()
    await ready()
    saved = await checkpoint(page)
    assert.deepEqual(
      saved.sessions.find((s) => s.id === source.id),
      source,
    )
    const project = saved.projects.find((p) => p.path === path)
    assert.equal(project.name, 'Slate Windows')
    assert.equal(project.icon, 'slate')
  })
  await run(async (page, click, capture) => {
    await page.setViewportSize({ width: 1000, height: 600 })
    await page.locator('article .question').waitFor()
    assert.deepEqual(await checkpoint(page), saved)
    await click('项目管理')
    await page.locator('.managed-projects .slate').waitFor()
    await capture('catalog-reopened')
    await click('关闭')
    await page.locator('.tree .thread.active[data-session-id="' + source.id + '"]').waitFor()
  })
}
