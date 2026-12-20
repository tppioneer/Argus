// Archived reference only. Do not register these scenarios in any test runner.
// Some historic sequences change deployment mid-session or probe policy boundaries.
import assert from 'node:assert/strict'

const configFile = '**/argus.config.json'
const enable = (page) =>
  page.route(configFile, (route) => route.fulfill({ json: { guardrails: { enabled: true } } }))

export async function settings({ page, open }) {
  // First read the actual default shipped in dist. Visiting a gallery example
  // must not persist an opt-in in the next product screen.
  await open('argus-guardrails.html#sensitive')
  await page.locator('.gr-models').waitFor()
  const url = 'argus-modes.html?project=1#select'
  async function checkOff() {
    await open(url)
    await page.locator('.dr-picked').click()
    assert.equal(await page.locator('.dr-scope,.dr-zone,.dr-intercept').count(), 0)
    assert.equal(await page.locator('.dr-option:disabled').count(), 0)
    assert.doesNotMatch(await page.locator('body').innerText(), /企业 Agent|安全护栏/)
  }
  await checkOff()
  await open('argus-bot.html')
  await page.locator('.bs-start').waitFor()
  assert.equal(await page.locator('.rl-guard-link').count(), 0)
  await page.route(configFile, (route) => route.fulfill({ json: {} }))
  await checkOff()
  await page.unroute(configFile)
  await enable(page)
  await open(url)
  const el = (s) => page.locator(s)
  const tap = (s) => el(s).click()
  const item = (s, text) => el(s).filter({ hasText: text })
  await el('.dr-scope').waitFor()
  assert.match(await el('.dr-scope').innerText(), /敏感仓库/)
  assert.match(await el('.dr-picked').innerText(), /企业 Agent/)
  await tap('.dr-picked')
  assert.equal(await el('.dr-option:disabled').count(), 2)
  assert.ok(await item('.dr-source button', 'Codex').isDisabled())
  await tap('.dr-target .dr-auto')
  assert.match(await el('.dr-estimate').innerText(), /Qwen3-Coder/)
  await tap('.dr-scope')
  assert.match(await item('button.gr-tr', 'Scratch').innerText(), /非 Git 目录/)
  assert.match(await item('button.gr-tr', 'Pixel Kit').innerText(), /无法识别/)
  await item('.gr-filters button', '已在白名单').click()
  assert.equal(await el('button.gr-tr').count(), 2)
  await item('button.gr-tr', 'Orbit Web').click()
  await tap('.dr-picked')
  assert.equal(await el('.dr-option:disabled').count(), 0)
  await item('.dr-option', 'GPT-5.4').click()
  const draft = '检查登录失败原因，先给分析。'
  await el('.dr-input textarea').fill(draft)
  await tap('.dr-plus')
  await item('.dr-report-menu button', 'Nova API').click()
  assert.ok(await el('.dr-send').isDisabled())
  assert.match(await el('.dr-intercept').innerText(), /Nova API/)
  await tap('.dr-intercept button')
  assert.equal(await el('.dr-input textarea').inputValue(), draft)
  assert.ok(await el('.dr-send').isEnabled())
  assert.equal(await el('.sm-dialog').count(), 0)
  await tap('.dr-send')
  assert.match(await el('.sm-dialog').innerText(), /Qwen3-Coder/)
  await page.keyboard.press('Escape')
  await open(url)
  for (const mode of ['并行对比', '团队协作']) {
    await page.getByRole('radio', { name: mode, exact: true }).click()
    assert.ok(await page.getByRole('checkbox', { name: 'Codex', exact: true }).isDisabled())
    assert.ok(await el('select[aria-label="企业 Agent 模型"] option[value="GPT-5.4"]').isDisabled())
  }
  await open('argus-modes.html?project=3#select')
  assert.match(await el('.dr-scope').innerText(), /待核验/)
  await el('.dr-input textarea').fill('保留来源的草稿')
  await tap('.dr-context .dr-relative > button')
  await item('.dr-context .dr-menu button', 'Scratch').click()
  assert.match(await el('.dr-scope').innerText(), /仅内部/)
  await el('.dr-input textarea').fill('')
  assert.match(await el('.dr-scope').innerText(), /普通目录.*可用外部/)
  await page.unroute(configFile)
  await checkOff()
}

export async function scenarios({ page, open }) {
  const el = (s) => page.locator(s)
  const tap = (s) => el(s).click()
  for (const key of ['unknown', 'stale', 'plain']) {
    await open('argus-guardrails.html#' + key)
    await el('.gr-models').waitFor()
    assert.equal(await el('.gr-choice:disabled').count(), key === 'plain' ? 0 : 2)
  }
  assert.match(await el('.gr-explain').innerText(), /普通目录/)
  await el('.gr-choice').filter({ hasText: 'GPT-5.4' }).click()
  await tap('.dr-plus')
  await el('.gr-project button').filter({ hasText: 'Nova API' }).click()
  assert.ok(await el('.dr-send').isDisabled())
  const draft = await el('textarea').inputValue()
  await el('textarea').press('Enter')
  assert.equal(await el('.gr-status').count(), 0)
  await tap('.gr-block .gr-primary')
  assert.equal(await el('textarea').inputValue(), draft)
  assert.match(await el('.gr-status').innerText(), /确认后发送/)
  await tap('.gr-attach button')
  assert.match(await el('.dr-estimate').innerText(), /内部/)
  await open('argus-guardrails.html#busy')
  await el('textarea').press('Enter')
  assert.match(await el('.gr-status').innerText(), /等待/)
  await tap('.gr-sim')
  assert.match(await el('.dr-estimate').innerText(), /内部/)
  await open('argus-guardrails.html#bot')
  await el('.gr-tline').last().click()
  assert.match(await el('.gr-note').innerText(), /Nova API/)
  await tap('.gr-sim')
  assert.equal(await el('.gr-state.waiting').count(), 0)
  assert.match(await el('.gr-tline').last().innerText(), /内部/)
}

export async function guardedBot({ page, open }) {
  await enable(page)
  const el = (s) => page.locator(s)
  const tap = (s) => el(s).click()
  await open('argus-bot.html')
  assert.match(await el('.rl-guard-link').innerText(), /主控仅内部/)
  await el('.be-pick').nth(1).click()
  await tap('.rl-compose .bs-send')
  const item = (project) => el('.rl-line').filter({ hasText: project })
  assert.equal(
    await item('Orbit Web').locator('.rl-route-zone').getAttribute('data-zone'),
    'external',
  )
  assert.equal(
    await item('Nova API').locator('.rl-route-zone').getAttribute('data-zone'),
    'internal',
  )

  // Changing the selected project must not erase the origin of an unsent title.
  await open('argus-bot.html')
  const choose = async (name) => {
    await page.getByLabel('选择项目', { exact: true }).click()
    await page.locator('.qb-project .qb-option[aria-label="' + name + '"]').click()
  }
  await choose('Nova API')
  await el('.rl-compose textarea').fill('登录超时异常')
  await choose('Orbit Web')
  await el('.rl-compose textarea').press('Enter')
  assert.equal(
    await item('Orbit Web').locator('.rl-route-zone').getAttribute('data-zone'),
    'internal',
  )

  // The middle report belongs to a sensitive repo, but the historical connection
  // used a now-ineligible endpoint. Never reuse the approval for a new session.
  await open('argus-bot.html')
  await el('.rl-thread').first().click()
  await tap('.rl-artifact .rl-soft')
  await tap('.rl-from')
  await tap('.rl-modal footer .rl-link')
  await tap('.rl-modal .primary')
  await tap('.rl-compose .bs-send')
  const previous = el('[data-session="S-1046"]')
  assert.equal(await previous.locator('.rl-route-zone').getAttribute('data-zone'), 'blocked')
  assert.equal(await previous.locator('.rl-approve').count(), 0)
  assert.equal(await el('.rl-line .rl-review').count(), 2)
  await previous.locator('.rl-guard-resume').click()
  assert.equal(await previous.count(), 0)
  assert.equal(
    await item('Nova API').locator('.rl-route-zone').getAttribute('data-zone'),
    'internal',
  )
  assert.equal(await item('Nova API').locator('.rl-analysis').count(), 1)
  assert.equal(await el('.rl-line .rl-review').count(), 2)
}

export async function guardedHistory({ page, open }) {
  await enable(page)
  const el = (s) => page.locator(s)
  await open('argus-history.html#thread-19')
  assert.match(await el('.drawer h2').innerText(), /补充超时重试测试/)
  assert.ok(await el('.drawer .composer button').isDisabled())
  assert.match(await el('.history-guard').innerText(), /内部模型/)
  await el('.history-guard button').click()
  assert.match(await el('.dr-scope').innerText(), /敏感仓库/)
  assert.match(await el('.dr-context').innerText(), /Nova API/)
  await open('argus-history.html#thread-19')
  assert.match(await el('.drawerTitle').innerText(), /历史会话预览/)
  await open('argus-history.html#thread-3')
  const field = el('.drawer .composer textarea')
  await field.fill('检查超时重试')
  assert.ok(await el('.drawer .composer button').isEnabled())
  await field.press('Enter')
  assert.equal(await field.inputValue(), '')
  assert.equal(await el('.drawer .conversation .user').last().innerText(), '检查超时重试')
}

export async function guardedWorkbench({ page, open }) {
  await enable(page)
  await open('argus-workbench.html')
  const el = (s) => page.locator(s)
  const project = el('.tree .group').filter({ hasText: 'Nova API' })
  const row = project.locator('button.session').filter({ hasText: '设计用户鉴权接口' })
  await project.locator('.wExp').waitFor()
  if (!(await row.isVisible())) await project.locator('.wExp').click()
  await row.click()
  assert.match(await el('.th-guard').innerText(), /仅允许内部模型/)
  const field = el('.composer textarea')
  const msg = '核对访问失败的原因'
  await field.fill(msg)
  assert.ok(await el('.composer .send').isDisabled())
  await field.press('Enter')
  assert.equal(await field.inputValue(), msg)
  await el('.th-guard-switch').click()
  assert.equal(await field.inputValue(), msg)
  assert.ok(await el('.composer .send').isEnabled())
  await field.press('Enter')
  assert.equal(await field.inputValue(), '')
}

// Historical gallery sequence, kept with the other inactive guardrail fixtures.
export async function guardrailGallery({ page, open }) {
  await open('guide.html#07A')
  await page.getByLabel('搜索原型').fill('69A')
  assert.equal(await page.locator('nav a').count(), 1)
  await page.locator('nav a').click()
  await page.getByText('npm run visual -- --id 69A', { exact: true }).waitFor()
  await page.keyboard.press('ArrowRight')
  await page.locator('a[aria-current][href="#S01"]').waitFor()
  const launch = page.locator('#launch')
  assert.equal(await launch.getAttribute('href'), './argus-guardrails.html#sensitive')
  await page.getByLabel('搜索原型').fill('安全护栏')
  assert.equal(await page.locator('nav a').count(), 6)
  await page.locator('a[href="#S05"]').click()
  await page.getByText('npm run visual -- --id S05', { exact: true }).waitFor()
  assert.equal(await launch.getAttribute('href'), './argus-guardrails.html#bot')
  await page.keyboard.press('ArrowRight')
  await page.locator('a[aria-current][href="#P01"]').waitFor()
  assert.equal(await launch.getAttribute('href'), './argus-thread.html#options')
}
