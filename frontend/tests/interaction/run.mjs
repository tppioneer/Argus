import { settings, scenarios, guardedBot, guardedHistory, guardedWorkbench } from './guardrails.mjs'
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
  await page.getByRole('button', { name: 'Codex 更多操作' }).click()
  await page.locator('.dr-menu .lucide-history').click()
  assert.equal(
    await page.getByRole('switch', { name: '在本机建立会话索引' }).getAttribute('aria-checked'),
    'false',
  )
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
    await send.click()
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
  await page.getByRole('checkbox', { name: 'S-1042' }).click()
  await action.click()
  assert.equal(await page.locator('.rc-scope-row').count(), 1)
  await page.keyboard.press('Escape')
  await page.locator('.rc-confirm').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('.rc-datarow').count(), 8)
  await page.getByLabel('回收选项').click()
  await page.locator('.rc-menu button').filter({ hasText: '仅归档会话' }).click()
  await action.click()
  await page.locator('.rc-cheer .primary').click()
  assert.equal(await page.locator('.rc-history-list button').count(), 1)
  assert.match(await page.locator('.rc-restore').innerText(), /Worktree 已保留/)
}

async function gallery({ page, open }) {
  await open('guide.html#07A')
  assert.equal(await page.locator('nav a').count(), 102)
  assert.equal(await page.locator('nav h2').count(), 11)
  assert.equal(
    await page.locator('#screen').evaluate(async (img) => {
      await img.decode()
      return img.naturalWidth
    }),
    2832,
  )
  assert.match(await page.locator('#launch').getAttribute('href'), /argus-history.html#project/)
  await page.keyboard.press('ArrowRight')
  await page.locator('a[aria-current][href="#07B"]').waitFor()
  await page.getByLabel('搜索原型').fill('69A')
  assert.equal(await page.locator('nav a').count(), 1)
  await page.locator('nav a').click()
  await page.getByText('npm run visual -- --id 69A', { exact: true }).waitFor()
  await page.keyboard.press('ArrowRight')
  await page.locator('a[aria-current][href="#S01"]').waitFor()
  const launch = page.locator('#launch')
  assert.equal(await launch.getAttribute('href'), './argus-guardrails.html#sensitive')
  await page.getByLabel('搜索原型').fill('安全护栏')
  assert.equal(await page.locator('nav a').count(), 5)
  await page.locator('a[href="#S05"]').click()
  await page.getByText('npm run visual -- --id S05', { exact: true }).waitFor()
  assert.equal(await launch.getAttribute('href'), './argus-guardrails.html#bot')
  assert.ok(await page.locator('#next').isDisabled())
}

const checks = [
  ['会话工作台拦截外部发送并保留草稿', guardedWorkbench],
  ['受限历史会话保持只读与原有归属', guardedHistory],
  ['Bot 分仓分配、阻止原外部会话续改和新建内部会话', guardedBot],
  ['默认关闭、按部署开启、附件与多 Agent 校验', settings],
  ['护栏演练、非 Git 目录和排队恢复', scenarios],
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
