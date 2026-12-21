import { projectFlow } from './project-flow.mjs'
import { handoff, regularThread } from './handoff.mjs'
import { sourcePane } from './source-pane.mjs'
import { teamWindow } from './team.mjs'
import { historyLayout } from './history-layout.mjs'
import { readFileSync } from 'node:fs'
import { assertStandardBuild } from '../standard.mjs'
import assert from 'node:assert/strict'
import { createScene, withBrowser } from '../browser.mjs'
import catalogSmoke from '../../src/catalog/smoke.mjs'

// 额外验证取消、保护和键盘路径。完整图集的操作和断言位于 tests/visual/scenes。
async function setup({ page, open }) {
  await open('argus-modes.html#onboard')
  const pick = (name) => page.getByRole('checkbox', { name, exact: true })
  const scope = page.locator('.dr-import')
  assert.ok(await page.locator('.dr-choose .primary').isDisabled())
  assert.ok(await pick('Claude Code').isDisabled())
  await pick('Codex').click()
  await scope.click()
  await page.getByRole('radio', { name: '全部项目' }).click()
  await page.keyboard.press('Escape')
  assert.match(await scope.innerText(), /仅已添加的项目/)
  await scope.click()
  await page.getByRole('switch', { name: '在本机建立会话索引' }).click()
  await page.getByRole('button', { name: '保存设置' }).click()
  assert.match(await scope.innerText(), /不索引历史会话/)

  await page.getByRole('button', { name: '设置 Codex 的模型' }).click()
  await pick('GPT-5.4').click()
  await pick('GPT-5.3-Codex').click()
  assert.ok(await pick('GPT-5.4 mini').isDisabled())
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.dr-edit').first().innerText(), 'GPT-5.4')
  await page.locator('.dr-choose .primary').click()
  await page.locator('.dr-session').waitFor()
  await page.getByRole('button', { name: '设置', exact: true }).click()
  await page.getByRole('button', { name: 'Agent 与模型', exact: true }).click()
  await page.getByRole('button', { name: '管理 Codex', exact: true }).click()
  assert.equal(
    await page.getByRole('switch', { name: '在本机建立会话索引' }).getAttribute('aria-checked'),
    'false',
  )
}

async function composerKeys({ page, open }) {
  const key = 'argus.settings.preview.v1'
  await open('argus-workbench.html')
  await page.evaluate((k) => {
    localStorage.setItem(k, JSON.stringify({ send: 'Ctrl + Enter 发送', history: '默认展开' }))
  }, key)
  await open('argus-workbench.html')
  const button = (name) => page.getByRole('button', { name, exact: true })
  const dialog = page.getByRole('dialog', { name: '设置', exact: true })
  await button('确认选择').click()
  const input = page.locator('.composer textarea')
  await input.fill('请补测')
  await input.press('End')
  await input.press('Shift+Enter')
  assert.equal(await input.inputValue(), '请补测\n')
  await page.keyboard.insertText('取消授权')
  for (const event of [{ isComposing: true }, { keyCode: 229 }, { repeat: true }]) {
    await input.dispatchEvent('keydown', { key: 'Enter', code: 'Enter', ...event })
    assert.equal(await input.inputValue(), '请补测\n取消授权')
  }
  await input.press('Control+Enter')
  assert.equal(await input.inputValue(), '请补测\n取消授权')
  await input.press('Control+,')
  assert.equal(await dialog.count(), 0)

  await input.press('Enter')
  assert.equal(await input.inputValue(), '')
  assert.ok(await button('停止生成').isVisible())
  await input.fill('下一条草稿')
  await input.press('Enter')
  await page.getByText('已补测取消授权的场景。').waitFor()
  assert.equal(await input.inputValue(), '下一条草稿')
  await page.locator('.composer .send').click()
  await page.locator('.th-checkpoint').waitFor()
  assert.equal(await input.inputValue(), '')

  await button('设置').click()
  assert.doesNotMatch(await dialog.innerText(), /快捷键|Ctrl/)
  await button('完成').click()
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)
  assert.equal(saved.history, '默认展开')
  assert.ok(!Object.hasOwn(saved, 'send'))
}

async function modes({ page, open }) {
  await open('argus-modes.html#select')
  const mode = (name) => page.getByRole('radio', { name, exact: true })
  const input = page.getByLabel('任务', { exact: true })
  const draft = '给登录页补一个回归测试。'
  const send = page.locator('.dr-send')
  await input.fill(draft)
  await mode('单个 Agent').press('ArrowRight')
  assert.equal(await mode('并行对比').getAttribute('aria-checked'), 'true')
  const members = page.locator('.sm-name')
  await members.nth(2).click()
  await members.nth(1).click()
  assert.ok(await send.isDisabled())
  await members.nth(1).click()
  await mode('并行对比').press('End')
  await page.getByRole('button', { name: '将 ZCode 设为主控' }).click()
  await send.click()
  const assignments = page.locator('.sm-result')
  assert.equal(await assignments.count(), 2)
  assert.match(await assignments.filter({ hasText: 'ZCode' }).innerText(), /主控 Agent/)
  await page.keyboard.press('Escape')
  await mode('团队协作').press('Home')
  assert.equal(await input.inputValue(), draft)
  assert.equal(await page.locator('.sm-running').count(), 0)

  // 连续分配，验证同占用数时轮换，释放后优先回到低占用模型。
  await page.locator('.dr-picked').click()
  await page.locator('.dr-target .dr-auto').click()
  for (const model of ['GPT-5.3-Codex', 'GPT-5.4 mini', 'GPT-5.3-Codex', 'GPT-5.4 mini']) {
    await input.fill(draft)
    await input.press('Enter')
    assert.equal(await assignments.locator('small').innerText(), model)
    await page.locator('.sm-assign').click()
  }
  assert.equal(await page.locator('.dr-estimate b').innerText(), 'GPT-5.4')
  await page.locator('.sm-running').nth(1).click()
  await page.locator('.sm-end').click()
  assert.equal(await page.locator('.dr-estimate b').innerText(), 'GPT-5.3-Codex')
}

async function bot({ page, open }) {
  await open('argus-bot.html')
  const button = (name) => page.getByRole('button', { name, exact: true })
  await button('切换 Bot').click()
  await page.locator('.qb-add').click()
  const create = page.locator('.qb-create-button')
  assert.ok(await create.isDisabled())
  await page.getByLabel('Bot 名称', { exact: true }).fill(' 小汐 ')
  await create.click()
  assert.match(await page.getByRole('alert').innerText(), /同名/)
  await page.locator('.qb-disclosure').click()
  const tool = page.locator('.qb-tools button').first()
  await tool.click()
  await page.locator('.qb-segment button').last().click()
  assert.equal(await tool.getAttribute('aria-pressed'), 'false')
  await page.locator('.qb-segment button').first().click()
  assert.equal(await tool.getAttribute('aria-pressed'), 'true')
  await button('取消').click()

  const example = '按标题分析 DTS 80632517，先给修改方案。'
  await button('编辑示例').click()
  await button('新增示例').click()
  await page.getByLabel('示例标题').fill('分析指定问题单')
  await page.getByLabel('示例内容').fill(example)
  await page.getByRole('dialog').getByRole('button', { name: '完成' }).click()
  await button('完成编辑').click()
  await open('argus-bot.html')
  await button(example).click()
  assert.equal(await page.getByLabel('任务输入').inputValue(), example)
  assert.equal(await page.locator('.rl-analysis').count(), 0)
  await page.getByLabel('任务输入').fill('原有要求')
  await button(example).click()
  assert.equal(await page.getByLabel('任务输入').inputValue(), '原有要求\n' + example)
}

async function reclaim({ page, open }) {
  await open('argus-space.html')
  await page.locator('.bs-history').click()
  await page.locator('.rl-modal .primary').click()
  const all = page.getByLabel('全选可回收工作区')
  const action = page.locator('.rc-action > button').first()
  const filter = (name) => page.locator('.rc-toolbar button').filter({ hasText: name })
  await filter('已保护').click()
  assert.ok(await action.isDisabled())
  assert.ok(await all.isDisabled())
  assert.equal(await page.locator('.rc-datarow [role=checkbox]:disabled').count(), 3)
  await filter('全部').click()
  await all.click()
  assert.ok(await action.isDisabled())
  assert.ok(await page.getByLabel('同时清理工作区').isDisabled())
  await page.getByRole('checkbox', { name: 'S-1042' }).click()
  await page.getByLabel('同时清理工作区').check()
  await action.click()
  assert.equal(await page.locator('.rc-scope-row').count(), 1)
  await page.keyboard.press('Escape')
  await page.locator('.rc-confirm').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('.rc-datarow').count(), 8)
  await page.getByLabel('同时清理工作区').uncheck()
  await action.click()
  await page.locator('.rc-cheer .primary').click()
  assert.equal(await page.locator('.rc-history-list button').count(), 1)
  assert.match(await page.locator('.rc-restore').innerText(), /Worktree 已保留/)
  await page.locator('.rc-top .b-sub').click()
  await page.getByLabel('查看 S-1052').click()
  await page.getByRole('button', { name: '仅归档此会话' }).click()
  assert.match(await page.locator('.rc-cheer').innerText(), /已归档 1 个会话[\s\S]*均已保留/)
}

async function gallery({ page, open }) {
  await open('guide.html#07A')
  const { pages, toc } = JSON.parse(
    readFileSync(new URL('../../../design/screens.json', import.meta.url), 'utf8'),
  )
  assert.equal(await page.locator('nav a').count(), pages.length)
  assert.equal(await page.locator('nav h2').count(), toc.length)
  assert.equal(
    await page.locator('#screen').evaluate(async (img) => {
      await img.decode()
      return img.naturalWidth
    }),
    2832,
  )
  assert.match(await page.locator('#launch').getAttribute('href'), /argus-history.html#project/)
  const measure = page.locator('#measure')
  await measure.click()
  await page.locator('#mark').waitFor()
  assert.match(await page.locator('#bounds').innerText(), /实测.*CSS px/)
  const url = new URL(await page.locator('#spec').getAttribute('href'), page.url())
  const response = await page.request.get(url.href)
  assert.equal((await response.json()).id, '07A')
  await measure.click()
  await page.keyboard.press('ArrowRight')
  await page.locator('a[aria-current][href="#07B"]').waitFor()
  await page.getByLabel('搜索原型').fill('69A')
  assert.equal(await page.locator('nav a').count(), 1)
  await page.locator('nav a').click()
  await page.getByText('npm run visual -- --id 69A', { exact: true }).waitFor()
  const launch = page.locator('#launch')
  await page.getByLabel('搜索原型').clear()
  await page.locator('a[href="#P01"]').click()
  await page.locator('a[aria-current][href="#P01"]').waitFor()
  assert.equal(await launch.getAttribute('href'), './argus-thread.html#options')
  await page.locator('a[href="#P04"]').click()
  await page.getByRole('heading', { name: '默认打开方式', exact: true }).waitFor()
  await page.locator('a[href="#C13"]').click()
  await page.getByText('npm run visual -- --id C13', { exact: true }).waitFor()
  assert.equal(await launch.getAttribute('href'), './argus-thread.html#reply')
  await page.locator('a[href="#C16"]').click()
  await page.getByText('npm run visual -- --id C16', { exact: true }).waitFor()
  for (const [id, route] of [
    ['C17', '#reply'],
    ['C20', ''],
    ['H01C', '#handoff'],
    ['H02G', '#publish'],
    ['H02J', '#handoff'],
  ]) {
    await page.locator('a[href="#' + id + '"]').click()
    await page.getByText('npm run visual -- --id ' + id, { exact: true }).waitFor()
    assert.equal(await launch.getAttribute('href'), './argus-thread.html' + route)
    await page.locator('#screen').evaluate((img) => img.decode())
  }
  const last = page.locator('a[href="#' + pages.at(-1).no + '"]')
  await last.click()
  await page.locator('a[aria-current][href="#' + pages.at(-1).no + '"]').waitFor()
  assert.ok(await page.locator('#next').isDisabled())
}

async function sessionDock({ page, open }) {
  await open('argus-workbench.html')
  const button = (name) => page.getByRole('button', { name, exact: true })
  const question = page.locator('.write-space > .question')
  const input = page.locator('.question + .composer textarea')
  const chat = page.locator('.chat-scroll')
  await input.waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.setViewportSize({ width: 1000, height: 600 })
  await button('终端').click()
  const draft = '保留这条草稿。\n'.repeat(10)
  await input.fill(draft)
  const before = await question.boundingBox()
  const distance = await chat.evaluate((node) => {
    node.scrollTop = node.scrollHeight
    return node.scrollTop
  })
  assert.ok(distance > 0)
  assert.deepEqual(await question.boundingBox(), before)
  const composer = await page.locator('.composer').boundingBox()
  assert.ok(Math.abs(before.y + before.height - composer.y) < 1)
  assert.ok(composer.y + composer.height <= (await page.locator('.terminal').boundingBox()).y)
  const selected = page.getByRole('radio', { name: '创建独立账号' })
  await selected.click()
  await button('收起问题').click()
  assert.equal(await button('确认选择').count(), 0)
  await button('展开问题').click()
  assert.ok(await selected.isChecked())
  assert.equal(await input.inputValue(), draft)
  await button('确认选择').click()
  assert.equal(await question.count(), 0)
  assert.equal(await page.locator('.composer textarea').inputValue(), draft)
  await button('重新选择').click()
  assert.ok(await selected.isChecked())
  const track = await chat.evaluate((node) => {
    const style = getComputedStyle(node, '::-webkit-scrollbar')
    return [style.width, style.height]
  })
  assert.deepEqual(track, ['10px', '10px'])
}

async function quickEntry({ page, open }) {
  await open('argus-thread.html')
  const frame = page.frameLocator('iframe')
  const menu = async (name) => {
    await frame.getByRole('button', { name: '更多操作', exact: true }).click()
    await frame.getByRole('menuitem', { name, exact: true }).click()
  }
  const field = frame.locator('.composer textarea')
  await field.fill('留在普通会话的草稿')
  await menu('演练切换 Agent')
  await frame.locator('.qa-quota').waitFor()
  assert.equal(await field.inputValue(), '')
  await menu('返回对话工作台')
  await frame.getByRole('button', { name: '确认选择', exact: true }).waitFor()
  assert.equal(await field.inputValue(), '留在普通会话的草稿')
  await menu('演练快捷提交')
  await frame.locator('.qa-fab').waitFor()
  assert.equal(await frame.locator('.qa-quota').count(), 0)
  assert.equal(await field.inputValue(), '')
}

// The old guardrails.mjs examples are intentionally excluded. Keep a standard
// build and a fresh browser context per flow for the entire run.
assertStandardBuild()
const checks = [
  ['会话确认区固定、收起、重新选择与草稿保留', sessionDock],
  ['统一新建入口、项目计数、归档恢复与自建项目', projectFlow],
  ['团队协作窗口尺寸与提交入口', teamWindow],
  ['项目会话列表的客户端尺寸与位置', historyLayout],
  ['工作台演练入口与原会话草稿隔离', quickEntry],
  ['演练不影响工作台审批，角色、模型与会话执行者独立', regularThread],
  ['额度耗尽、跨 Agent 交接、提交配置与当前会话提示词', handoff],
  ['会话代码只读预览、切换文件、行号与返回变更', sourcePane],
  ['回车发送、换行、输入法与生成中保护、清理旧发送偏好', composerKeys],
  ['设计索引、原图与演练入口', gallery],
  ['组件目录', catalogSmoke],
  ['接入范围与模型选择保护', setup],
  ['键盘切换、保留草稿与模型轮询', modes],
  ['Bot 重名、MCP 角色隔离与示例持久化', bot],
  ['受保护工作区、取消清理与仅归档', reclaim],
]

await withBrowser(async (runtime) => {
  for (const [label, run] of checks) {
    const scene = await createScene(runtime)
    try {
      await run(scene)
      assert.deepEqual(scene.errors, [])
      console.log('✓', label)
    } catch (cause) {
      throw new Error(`交互检查失败 [${label}] ${scene.errors.join('\n')}`, { cause })
    } finally {
      await scene.context.close()
    }
  }
})
