import {
  checkPageSample,
  checkLongConversations,
  seedLongConversations,
} from './long-conversation.mjs'
import { finishSettings } from './finish-settings.mjs'
import { startSession } from './project-create.mjs'
import { createInterface } from 'node:readline'
import { execFileSync, spawn } from 'node:child_process'
import { reviewMock } from './mock-review.mjs'
// Normal Windows flow. Pin the Codex binary, isolate its profile, and serve
// deterministic SSE on loopback. Never send a test message to a paid endpoint.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'

async function verifyChatBody(locator) {
  const metrics = await locator.evaluate((el) => {
    const style = getComputedStyle(el)
    return [style.fontSize, style.lineHeight]
  })
  assert.deepEqual(metrics, ['15px', '24.375px'])
}

async function verifyBotMenu(page, capture, withHistory) {
  const parent = page.locator('.project-bots .bot-options')
  const buttons = parent.locator('button')
  await buttons.last().waitFor()
  const rows = await buttons.evaluateAll((items) =>
    items.map((item) => {
      const { width, height } = item.getBoundingClientRect()
      const { left } = item
        .querySelector('.dropdown-name, span:not(.divider)')
        .getBoundingClientRect()
      return [width, height, left]
    }),
  )
  assert.deepEqual(
    (await buttons.allTextContents()).map((name) => name.trim().split(' · ')[0]),
    ['历史对话', '执行配置', '主控 MCP 工具', '工具调用记录', ...(withHistory ? ['回收空间'] : [])],
  )
  for (const row of rows) assert.deepEqual(row, rows[0])
  await capture(withHistory ? 'codex-bot-actions' : 'codex-bot-actions-empty')
}

// Normal Windows flow checks actual layout in the Wails host.
export async function liveJourney(run) {
  const home = mkdtempSync(join(process.env.RUNNER_TEMP, 'ArgusCodex-'))
  const exe = process.env.ARGUS_TEST_CODEX
  assert(exe)
  if (process.env.ARGUS_TEST_VERSION === '0.179.0') process.env.CODEX_INSTALL_DIR = dirname(exe)
  else process.env.PATH = dirname(exe) + ';' + process.env.PATH
  process.env.CODEX_HOME = home
  delete process.env.OPENAI_API_KEY
  delete process.env.CODEX_API_KEY
  let mcpCalls = 0,
    attachmentDelivery = false,
    botMaterials = false
  let calls = 0,
    release
  const gate = new Promise((done) => {
    release = done
  })
  let finishDiscussion
  const botGate = new Promise((done) => {
    finishDiscussion = done
  })
  const opening = '## 两张单可以合并排查\n\n共同点是**从详情返回列表**后，原有的筛选条件丢失。'
  const reply =
    opening +
    "\n\n| 问题单 | 复现路径 | 需要核对 |\n| --- | --- | --- |\n| 25761001 | 查看详情后返回 | 筛选条件是否恢复 |\n| 25761006 | 搜索后进入详情再返回 | 搜索词是否保留 |\n\n### 建议先看这两处\n\n1. 进入详情前，记录列表的 `filter` 和 `page`。\n2. 返回列表后，对比地址栏参数与首次请求的参数。\n\n> 两张单的现象相似，是否同一根因还需要验证。\n\n```ts\nconst query = new URLSearchParams(location.search)\nconst filter = query.get('filter')\n```"
  let finishBatch
  const lastTwo = new Promise((done) => {
    finishBatch = done
  })
  const guide = '请按优先级排序。'
  const fiveIssues = `25761011 登录回跳。登录成功后刷新页面又回登录页，浏览器提示 Cookie 因 SameSite 被拒。请把这五单各列为一项独立的只读分析，保留单号，只给我分工方案，先别执行。
25761012 列表分页。第二页进入详情再返回，列表回到第一页，返回后的请求参数里没有 page，筛选条件仍在。
25761013 附件预览。文件下载正常，内嵌预览空白，浏览器提示 X-Frame-Options 为 DENY。
25761014 消息通知。同一条业务消息出现两次，两个通知的事件编号相同。
25761015 报表排序。金额 100 排在 20 前面，接口返回的金额字段是字符串。`
  const selectedRequest =
    '我勾着的三件现在就分头查吧，剩下两件留到下次。每件只根据现有描述给出证据、可能原因和一个验证办法，不改文件。'
  const analyses = [
    ['SameSite 被拒', '浏览器未保存会话 Cookie', '对照登录响应和刷新请求的 Cookie'],
    ['请求缺少 page', '返回时未恢复页码', '对比返回前后请求参数'],
    ['X-Frame-Options 为 DENY', '浏览器禁止内嵌', '核对预览响应头和控制台'],
  ]
  const assigned = []
  let reviewReceipt = false
  let expectRequest = false
  const queued = '再给出一个简短的测试标题。'
  const more = [
    '<send_user_message_question_reply>',
    JSON.stringify([
      { question: '接下来怎么处理？', answer: '继续上次会话', questionItemId: 'q1' },
      { question: '需要补充哪些检查项？', answer: '重试次数和用户提示', questionItemId: 'q2' },
    ]),
    '</send_user_message_question_reply>',
  ].join('\n')
  const title = '帮我整理登录超时的排查思路。'
  const server = createServer(async (req, res) => {
    if (req.url.startsWith('/mcp')) mcpCalls++
    if (req.url === '/mcp/notes' && req.method === 'POST') {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const { id, method, params } = JSON.parse(Buffer.concat(chunks).toString())
      if (id == null) {
        res.writeHead(202)
        res.end()
        return
      }
      const tools = [
        ['list_tickets', '查询问题单列表', '按负责人、状态和时间筛选'],
        ['show_details', '查看问题单详情', '按单号读取描述和处理进展'],
        ['list_mrs', '查询合并请求', '按项目和状态列出合并请求'],
      ].map(([name, title, description]) => ({
        name,
        title,
        description,
        inputSchema: { type: 'object', properties: {} },
      }))
      const result =
        method === 'initialize'
          ? {
              protocolVersion: params.protocolVersion,
              capabilities: { tools: {} },
              serverInfo: { name: 'notes', version: '1.0' },
            }
          : method === 'tools/list'
            ? { tools }
            : {}
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ id, jsonrpc: '2.0', result }))
      return
    }
    if (!req.url.endsWith('/responses')) {
      res.writeHead(404)
      res.end()
      return
    }
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    if (calls === 8) {
      const body = Buffer.concat(chunks).toString()
      botMaterials =
        body.includes('controller-markdown') &&
        body.includes('controller-text') &&
        !body.includes('removed-material')
    }
    if (!calls) {
      const body = Buffer.concat(chunks).toString()
      attachmentDelivery =
        body.includes('attachment-login') &&
        body.includes('attachment-retry') &&
        body.includes('input_image') &&
        !body.includes('attachment-removed')
    }
    const payload = Buffer.concat(chunks).toString()
    const discussion = payload.includes('本次：先看看这两张单有没有重复')
    const dispatch = payload.includes('本次：照刚刚那份安排去查吧')
    const follow = payload.includes('本次：再补一个复现条件')
    const report = payload.includes('ARGUS_EVIDENCE_V1')
    const single = payload.includes('本次：请独立排查 25761008 导出超时')
    const arrange = payload.includes('本次：25761011 登录回跳')
    const chosen = payload.includes('本次：' + selectedRequest)
    const checking = payload.includes('本次：现在还有哪些任务在执行')
    const inquiry =
      checking ||
      single ||
      arrange ||
      chosen ||
      report ||
      follow ||
      dispatch ||
      payload.includes('本次：前一批的分析进度')
    const n = inquiry ? 0 : ++calls
    const groups =
      n === 17 ? [[1, 2]] : n === 9 ? [[1, 6], [2], [3], [4, 5]] : [[1, 6], [2], [3], [4], [5]]
    let sample =
      n === 9 || n === 10 || n === 17
        ? JSON.stringify({
            Tasks: groups.map((Sources, i) => ({
              Title: ['保留搜索', '兼容上传', '修正分页', '订单规则', '重复提交'][i],
              Sources,
              Checks: Sources.map((n) => '核对第 ' + n + ' 条'),
              Depends: i === 4 ? [4] : [],
              Question: i === 3 ? '退款方式？' : '',
              Options: ['原路退回', '人工审核'],
              Reason: '按复现路径分组',
            })),
          })
        : discussion
          ? reply
          : n >= 11
            ? [
                '已核对来源并完成只读分析。',
                '',
                '## 核对结果',
                '',
                '| 操作 | 预期 |',
                '| --- | --- |',
                '| 返回列表 | 保留原筛选条件 |',
                '',
                '### 复现步骤',
                '',
                '1. 打开详情',
                '2. 返回列表',
                '',
                '```js',
                'restore(filter)',
                '```',
                '',
                '回归样例 · 每轮通过的检查项',
                '',
                '```chart',
                '[2, 4, 3, 5, 6, 7]',
                '```',
              ].join('\n')
            : n >= 7
              ? JSON.stringify({
                  summary: '将误用的减法改成加法，保留两个参数。',
                  verification: '运行项目中的求和测试。',
                  content: 'module.exports = (a,b) => a+b;\n',
                })
              : [
                  '正在整理登录超时的排查步骤',
                  '先检查网关响应时间，再核对登录服务的超时设置。',
                  '验证登录超时后的重试提示',
                  '补充检查重试次数和用户提示是否一致。',
                ][n - 1] || '已收到。'
    const message = { id: 'msg_' + n, type: 'message', role: 'assistant', content: [] }
    const response = { id: 'resp_' + n, status: 'in_progress', output: [] }
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    const emit = (type, fields) =>
      res.write('event: ' + type + '\ndata: ' + JSON.stringify({ type, ...fields }) + '\n\n')
    emit('response.created', { response })
    const callMCP = (name, args) => {
      const tool = {
        type: 'function_call',
        namespace: 'mcp__argus',
        name,
        call_id: 'call_' + name,
        arguments: JSON.stringify(args),
      }
      emit('response.output_item.done', { output_index: 0, item: tool })
      emit('response.completed', { response: { ...response, status: 'completed', output: [tool] } })
      if (!inquiry) calls--
      res.end()
    }
    if (checking) {
      if (!payload.includes('call_get_task_status')) return callMCP('get_task_status', {})
      sample = '已按当前快照核对进度。'
    } else if (single || arrange || chosen) {
      const input = JSON.parse(payload).input
      const prompt = input
        .flatMap((it) => it.content || [])
        .find((x) => x.text?.includes('本轮输入与快照：')).text
      const view = JSON.parse(prompt.split('本轮输入与快照：').at(-1).split('\n本次：')[0])
      const instruction = prompt.split('\n本次：').at(-1)
      const toolResponse = (name) =>
        input.find((x) => x.type === 'function_call_output' && x.call_id === 'call_' + name)
      if (!chosen && !toolResponse('create_tasks')) {
        const names = single
          ? ['导出超时']
          : ['登录回跳', '列表分页', '附件预览', '消息通知', '报表排序']
        const Tasks = names.map((Title, i) => ({
          Title,
          Reason: '独立问题',
          Sources: [i + 1],
          Facts: single ? [] : [fiveIssues.split('\n')[i].split('请把这五单')[0]],
          Checks: ['核对' + Title],
          Depends: [],
          Options: [],
          Question: '',
        }))
        return callMCP('create_tasks', { source: 'current', Tasks })
      }
      if (arrange) {
        sample = '分工已拟好，勾选要先看的问题。'
      } else if (!toolResponse('dispatch_tasks')) {
        // Codex serializes structured MCP results as a single timing-prefixed
        // string and plain content as input_text blocks. Read the actual reply.
        let plan = view.plan
        if (single) {
          const { output } = toolResponse('create_tasks')
          const text = typeof output === 'string' ? output : output.map((x) => x.text).join('\n')
          plan = JSON.parse(text.slice(text.indexOf('{')))
        }
        if (single) assert.ok(plan.directReadEligible)
        assert.equal(plan.selectedTaskIds.length, single ? 1 : 3)
        return callMCP('dispatch_tasks', {
          instruction,
          analysisRequest: chosen ? selectedRequest.split('。')[1] : '',
          intentRef: view.intentRef,
          selectedTaskIds: plan.selectedTaskIds,
          batchId: single ? plan.batchId : plan.id,
          planRevision: plan.revision,
        })
      } else {
        sample = '已收到派发回执。'
      }
    } else if (report) {
      // Reference only indices in this wake. The instructions describe all possible states.
      const reportPrompt = JSON.parse(payload)
        .input.flatMap((it) => it.content || [])
        .find((part) => part.text?.includes('ARGUS_EVIDENCE_V1')).text
      if (reportPrompt.includes('消息通知') && reportPrompt.includes('报表排序'))
        assert.match(reportPrompt, /用户主动排除/)
      const sources = JSON.parse(reportPrompt.split('\n').find((line) => line.startsWith('[{')))
      assert.ok(sources.length)
      sample = JSON.stringify({
        reviews: sources.map(({ index, body, proofGap }) => {
          // The five engineering cards intentionally return only Markdown.
          // Their target files still require a business decision. A "noted"
          // verdict would correctly be overridden and start a worker follow-up.
          if (proofGap)
            return {
              index,
              verdict: 'decision',
              text: '已分析现有材料，尚未修改或验证。',
              note: '请确认需要修改的目标模块。',
            }
          return body.includes('只完成了分工规划')
            ? { index, verdict: 'decision', text: '分析待核对', note: '请确认下一步范围。' }
            : { index, verdict: 'noted', text: '现有线索可作为**排查起点**。', note: '尚未实测。' }
        }),
      })
    } else if (follow) {
      if (!payload.includes('call_continue_task')) {
        const text = JSON.parse(payload)
          .input.flatMap((it) => it.content || [])
          .find((x) => x.text?.includes('本轮输入与快照：')).text
        const { intentRef, plan } = JSON.parse(
          text.split('本轮输入与快照：').at(-1).split('\n本次：')[0],
        )
        const task = plan.tasks[0]
        return callMCP('continue_task', {
          messageRef: intentRef,
          batchId: plan.id,
          revision: plan.revision,
          taskId: task.id,
          executionId: task.executionId,
          sessionId: task.sessionId,
        })
      }
      sample = '复现条件已关联。'
    } else if (dispatch) {
      if (!payload.includes('call_dispatch_tasks')) {
        const text = JSON.parse(payload)
          .input.flatMap((it) => it.content || [])
          .find((x) => x.text?.includes('本轮输入与快照：')).text
        const { intentRef, plan } = JSON.parse(
          text.split('本轮输入与快照：').at(-1).split('\n本次：')[0],
        )
        return callMCP('dispatch_tasks', {
          intentRef,
          selectedTaskIds: plan.selectedTaskIds,
          batchId: plan.id,
          planRevision: plan.revision,
          instruction: '照刚刚那份安排去查吧',
        })
      }
      if (!payload.includes('call_wait_for_tasks')) {
        const text = JSON.parse(payload)
          .input.flatMap((it) => it.content || [])
          .find((x) => x.text?.includes('本轮输入与快照：')).text
        const { plan } = JSON.parse(text.split('本轮输入与快照：').at(-1).split('\n本次：')[0])
        return callMCP('wait_for_tasks', {
          batchId: plan.id,
          planRevision: plan.version,
          condition: 'results',
          taskIds: plan.selectedTaskIds,
        })
      }
      assert.ok(payload.includes('subscriptionId'))
      sample = '已提交给独立执行队列。'
    } else if (inquiry) {
      if (!payload.includes('call_get_task_status')) return callMCP('get_task_status', {})
      sample = '已核对任务记录。'
    }
    if ([9, 10, 17].includes(n)) {
      if (!payload.includes('call_create_tasks'))
        return callMCP('create_tasks', {
          source: n === 17 ? 'previous' : n === 10 ? 'plan' : 'current',
          ...JSON.parse(sample),
        })
      sample = '建议分工已生成，请核对所选任务。'
    }
    if (discussion) {
      assert.equal(n, 16)
      if (!payload.includes('call_workers')) {
        assert.ok(payload.includes('mcp__argus'))
        const tool = {
          type: 'function_call',
          namespace: 'mcp__argus',
          name: 'list_agents',
          call_id: 'call_workers',
          arguments: '{}',
        }
        emit('response.output_item.done', { output_index: 0, item: tool })
        emit('response.completed', {
          response: { ...response, status: 'completed', output: [tool] },
        })
        calls--
        res.end()
        return
      }
      assert.ok(payload.includes('workerIds'))
    }
    if (n === 5) {
      const question = {
        id: 'login',
        header: '账号关联',
        question: '如果邮箱相同，如何处理已有账号？',
        options: [
          {
            label: '验证邮箱后关联已有账号 (Recommended)',
            description: '确认邮箱归属后沿用账号。',
          },
          { label: '创建独立账号', description: '分别保留登录身份。' },
        ],
      }
      const tool = {
        type: 'function_call',
        name: 'request_user_input',
        call_id: 'ask_login',
        id: 'fc_login',
        arguments: JSON.stringify({ questions: [question] }),
      }
      emit('response.output_item.done', { output_index: 0, item: tool })
      emit('response.completed', { response: { ...response, status: 'completed', output: [tool] } })
      res.end()
      return
    }
    const latestInput = JSON.parse(payload).input?.findLast?.((item) => item.role === 'user')
    if (/已确认单项分析|同项补充分析/.test(JSON.stringify(latestInput || {})) && !inquiry) {
      const ids = [...new Set(payload.match(/2576101[1-5]/g) || [])]
      if (ids.length) {
        assert.equal(ids.length, 1)
        const index = Number(ids[0]) - 25761011
        assert.ok(index >= 0 && index < 3)
        assert.ok(payload.includes(fiveIssues.split('\n')[index].split('请把这五单')[0]))
        assert.doesNotMatch(payload, /先别执行|只给我分工方案/)
        if (expectRequest) assert.ok(payload.includes('每件只根据现有描述'))
        assigned.push(ids[0])
        const [fact, cause, check] = analyses[index]
        sample =
          '证据：' +
          fact +
          '\n可能原因：' +
          cause +
          '\n验证办法：' +
          check +
          (reviewReceipt && index === 0
            ? '\n只完成了分工规划，等待确认后再推进。\n分析状态：待核对'
            : '\n分析状态：已分析')
      } else {
        sample +=
          '\n\n证据：返回后筛选丢失\n可能原因：状态未恢复\n验证办法：对照返回参数\n分析状态：已分析'
      }
    }
    emit('response.output_item.added', { item: message, output_index: 0 })
    const delta = (value) =>
      emit('response.output_text.delta', {
        delta: value,
        output_index: 0,
        content_index: 0,
        item_id: message.id,
      })
    const cut = discussion ? opening.length : 8
    delta(sample.slice(0, cut))
    if (discussion) await botGate
    if (n === 1) await gate
    if (n === 14 || n === 15) await lastTwo
    if (res.destroyed) return
    delta(sample.slice(cut))
    message.content = [{ type: 'output_text', text: sample }]
    emit('response.output_item.done', { item: message, output_index: 0 })
    response.status = 'completed'
    response.output = [message]
    // Only the loopback provider supplies sample counts. The CLI reports
    // the model's context capacity and the app consumes its usage event.
    response.usage = {
      input_tokens: 46000,
      output_tokens: 512,
      total_tokens: 46512,
      input_tokens_details: { cached_tokens: 0 },
      output_tokens_details: { reasoning_tokens: 0 },
    }
    emit('response.completed', { response })
    res.end()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + '/v1'
  const configPath = join(home, 'config.toml')
  const config = `model = "gpt-5.4"
model_provider = "argus"
[model_providers.argus]
name = "Argus"
base_url = "${base}"
wire_api = "responses"
[features]
default_mode_request_user_input = true
[mcp_servers.notes]
url = "http://127.0.0.1:${server.address().port}/mcp/notes"
`
  writeFileSync(configPath, config)
  const version = process.env.ARGUS_TEST_VERSION
  assert(version)
  // Only the throwaway thread created in this isolated profile. The application
  // must not change native state during passive verification.
  const checkArchive = version === '0.179.0'
  let fixtureThread = ''
  async function fixtureArchive(archived) {
    assert(fixtureThread && process.env.CODEX_HOME === home)
    const child = spawn(exe, ['app-server', '-c', 'mcp_servers.notes.enabled=false'], {
      cwd: home,
      stdio: ['pipe', 'pipe', 'ignore'],
      timeout: 15000,
      windowsHide: true,
    })
    const closed = once(child, 'exit')
    const messages = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
    async function rpc(id, method, params) {
      child.stdin.write(JSON.stringify({ id, method, params }) + '\n')
      for (;;) {
        const { value, done } = await messages.next()
        assert(!done, method)
        const result = JSON.parse(value)
        if (result.id === id) {
          assert(!result.error, method)
          return
        }
      }
    }
    try {
      await rpc(1, 'initialize', {
        clientInfo: { name: 'argus-test', version: '1' },
        capabilities: { experimentalApi: true },
      })
      child.stdin.write('{"method":"initialized","params":{}}\n')
      await rpc(2, archived ? 'thread/archive' : 'thread/unarchive', { threadId: fixtureThread })
    } finally {
      child.stdin.end()
      await closed
    }
  }
  const detected = async (page) => {
    const card = page.locator('.agent-device[aria-label="本机 Codex"][aria-busy=false]')
    await card.getByText(version, { exact: true }).waitFor()
    await card.getByText('支持原生对话', { exact: true }).waitFor()
    await card.getByText('查看安装位置', { exact: true }).waitFor()
    return card
  }
  const readGuide = (file) =>
    readFileSync(new URL('../src/ui/' + file + '.txt', import.meta.url), 'utf8')
      .replaceAll('\r\n', '\n')
      .trim()
  const guides = [
    ['Codex', 'codex'],
    ['OpenCode', 'opencode'],
    ['DeepSeek Harness', 'dsh'],
    ['Antigravity', 'agy'],
    ['ZCode', 'zcode'],
  ]
  async function checkPrompt(page, root, product) {
    const button = root.getByRole('button', { name: '复制安装提示词', exact: true })
    await button.click()
    await root.getByRole('button', { name: '已复制', exact: true }).waitFor()
    const content = await page.evaluate(() => window.wails.Clipboard.Text())
    const expected = readGuide('install-common') + '\n\n' + readGuide(product + '-install')
    assert.equal(content.replaceAll('\r\n', '\n'), expected)
    if (product === 'codex') assert.match(expected, /^npm install -g @openai\/codex$/m)
  }
  const readEffortProbe = (page, model, force = false) =>
    page.evaluate(
      async ({ model, force }) => {
        const rows = await window.wails.Call.ByName(
          'argus.local/desktop/internal/live.Service.ScanAgent',
          'codex',
          '',
          force,
        )
        if (!rows[0]?.Reasoning) throw new Error('Missing Codex effort catalog')
        return { ...rows[0].ModelProbe, fixedLevels: rows[0].Reasoning[model]?.length ?? 0 }
      },
      { model, force },
    )
  // Observe the loaded composer before asking for a cached or forced probe.
  // The configured model can be absent from the CLI's public model/list.
  const inspectEffort = async (page, capture, label, force = false) => {
    const button = page.getByRole('combobox', { name: '分配模型' })
    await button.click()
    const rail = page.getByRole('slider', { name: '选择推理强度' })
    if (label !== 'resume') {
      const models = page.getByRole('listbox', { name: '分配模型' })
      await models.getByTitle('gpt-5.4', { exact: true }).waitFor()
      const astra = models.getByTitle('gpt-6.3-astra', { exact: true })
      if (await astra.count()) await astra.click()
      else await models.getByTitle('gpt-5.4', { exact: true }).click()
      await rail.waitFor()
    }
    const model = await button.locator('.model-caption').innerText()
    if (label === 'resume') assert.equal(model, 'gpt-5.4')
    const readyMs = await page.evaluate(() => Math.round(performance.now()))
    const ticks = await rail.locator('.effort-dot').count()
    await capture('codex-effort-' + label)
    await page.keyboard.press('Escape')
    const probe = await readEffortProbe(page, model, force)
    console.log('Effort catalog', label, JSON.stringify({ readyMs, ticks, probe }))
    assert.equal(ticks, probe.fixedLevels > 1 ? probe.fixedLevels : 0)
    if (label !== 'resume') assert(ticks > 0)
  }
  const enter = async (page, capture) => {
    page.setDefaultTimeout(30000)
    if (await page.locator('[data-source=mock]').count()) await page.locator('button.mock').click()
    const button = (name) => page.getByRole('button', { name, exact: true })
    await button('使用默认目录').waitFor()
    await button('设置').click()
    await button('Agent 与模型').click()
    const access = page.getByRole('button', { name: 'Codex 详情', exact: true })
    await access.waitFor()
    await page
      .locator('.product-center h3 button')
      .getByText('重新检测')
      .or(page.locator('.product-center h3 button').filter({ hasText: '重新检测' }))
      .first()
      .waitFor()
    if (capture) await capture('codex-agent-access')
    await access.click()
    const diagnostics = page.locator('.product-diagnostics')
    if ((await diagnostics.getAttribute('open')) === null)
      await diagnostics.locator('summary').first().click()
    await detected(page)
    if (capture) {
      const dialog = page.getByRole('region', { name: '设置', exact: true })
      const tab = (name) => dialog.getByRole('button', { name, exact: true })
      await tab('指定 CLI 路径').waitFor()
      await capture('codex-live-agents')
      await diagnostics.locator('summary').first().click()
      await dialog.locator('.product-models').getByText('gpt-5.4', { exact: true }).waitFor()
      await capture('codex-agent-detail')
      await tab('返回 Agent 接入').click()
      await tab('模型目录').click()
      await capture('codex-agent-catalog')
      await tab('添加模型').click()
      const add = page.getByRole('dialog', { name: '添加模型', exact: true })
      await add.getByLabel('模型名称').fill('local-demo')
      await add.getByLabel('服务商').fill('Local')
      await capture('codex-agent-add')
      await add.getByRole('button', { name: '取消', exact: true }).click()
      await add.waitFor({ state: 'hidden' })
      await tab('Agent 接入').click()
      await tab('常规').click()
      await dialog.getByRole('radio', { name: '深色', exact: true }).check()
      await tab('显示与窗口').click()
      await tab('大字').click()
      await tab('110%').click()
      await tab('指定大小').click()
      await capture('codex-display-dark')
      await tab('恢复本页默认值').click()
      await tab('常规').click()
      await dialog.getByRole('radio', { name: '浅色', exact: true }).check()
      await tab('显示与窗口').click()
      assert.equal(await tab('均衡').getAttribute('aria-pressed'), 'true')
      assert.equal(await tab('100%').getAttribute('aria-pressed'), 'true')
      await capture('codex-display')
      await tab('常规').click()
      for (const name of ['网页链接', 'Markdown 文档']) {
        const trigger = dialog.getByRole('combobox', { name, exact: true })
        await trigger.click()
        await dialog.locator('.dropdown-menu').waitFor()
        const fits = await dialog.evaluate((el) => {
          const body = el.querySelector('.pref-scroll')
          const button = el.querySelector('footer .primary')
          if (!button)
            return body.scrollWidth === body.clientWidth && el.getBoundingClientRect().top === 46
          const gap = el.getBoundingClientRect().bottom - button.getBoundingClientRect().bottom
          return body.scrollWidth === body.clientWidth && gap > 0 && gap <= 20
        })
        assert(fits, name)
        if (name === '网页链接') await capture('codex-general')
        await trigger.click()
      }
      await tab('Agent 与模型').click()
      const settings = page.locator('.product-diagnostics')
      for (const [name, product] of [...guides, ['OpenCode ACP', 'opencode']]) {
        await tab((name === 'OpenCode ACP' ? 'OpenCode' : name) + ' 详情').click()
        if ((await settings.getAttribute('open')) === null)
          await settings.locator('summary').first().click()
        const card = settings.locator('.agent-device[aria-label="本机 ' + name + '"]')
        if (name === 'Codex') {
          await detected(page)
          await card.getByRole('button', { name: '重新检测', exact: true }).click()
          await detected(page)
          await card.getByText('立即引导', { exact: true }).waitFor()
        }
        await checkPrompt(page, card, product)
        await card.getByRole('button', { name: '官方文档' }).waitFor()
        const command = card.getByRole('button', { name: /^复制.*命令$/ })
        // AG-24 only offers login after the ACP probe confirms authorization is needed.
        if (product === 'agy') {
          await settings.locator('.agent-device[aria-busy="false"]').waitFor()
          assert.equal(await settings.getByRole('button', { name: '准备专用配置' }).count(), 0)
        }
        if (product === 'agy' && !(await card.getByText('待登录', { exact: true }).count())) {
          assert.equal(await command.count(), 0)
        } else {
          const expected = await command.getAttribute('title')
          if (product === 'agy')
            assert(['agy login', 'agy acp --app-data-dir argus-acp --login'].includes(expected))
          await command.click()
          await card.getByTitle(expected, { exact: true }).getByText('已复制').waitFor()
          assert.equal(await page.evaluate(() => window.wails.Clipboard.Text()), expected)
        }
        await tab('返回 Agent 接入').click()
      }
      console.log(
        'Windows clipboard verified for six install prompts and applicable terminal commands.',
      )
    }
    await page.keyboard.press('Escape')
    const center = page.getByRole('region', { name: '设置', exact: true })
    await page.waitForFunction(
      () =>
        !document.querySelector('.settings-page') ||
        document.querySelector('dialog[open]') !== null,
    )
    if (await button('放弃修改').isVisible()) await button('放弃修改').click()
    await center.waitFor({ state: 'hidden' })
    await button('使用默认目录').click()
    await page.locator('.draft .model-control').waitFor()
    assert.equal(await page.locator('.agent-device').count(), 0)
    const snap = await page.evaluate(() =>
      window.wails.Call.ByName('argus.local/desktop/internal/live.Service.Snapshot'),
    )
    assert.equal(snap.Programs[0].toLowerCase(), exe.toLowerCase())
    return page.getByRole('textbox', { name: 'Codex 消息' })
  }
  try {
    await run(async (page, click, capture, { home: profile }) => {
      page.setDefaultTimeout(30000)
      await page.locator('.detected-agents button').filter({ hasText: 'Codex' }).waitFor()
      await page
        .locator('.detected-agents .sc-first-row')
        .filter({ hasText: 'Codex' })
        .getByRole('button', { name: '检测模型' })
        .click()
      await page.getByRole('combobox', { name: 'codex 默认模型', exact: true }).waitFor()
      await capture('codex-onboarding')
      await click('下一步')
      await page.getByRole('dialog', { name: '选择要同步的项目' }).waitFor()
      await capture('codex-sync-onboarding')
      await click('暂时跳过')
      await page.getByRole('button', { name: '使用默认目录' }).waitFor()
      // Check only the fixed event codes. Never print or upload the local log.
      const file = join(profile, '.argus', 'log', 'argus.log')
      const codes = ['next:start', 'scan:ok', 'save:ok', 'projects:shown', 'workspace:shown']
      const observed = new Set()
      for (let i = 0; i < 30 && observed.size < codes.length; i++) {
        await page.waitForTimeout(100)
        for (const hit of readFileSync(file, 'utf8').matchAll(/stage=(\w+) result=(\w+)/g)) {
          const code = hit[1] + ':' + hit[2]
          if (codes.includes(code)) observed.add(code)
        }
      }
      assert.equal(observed.size, codes.length, 'Windows onboarding log')
      console.log('Setup trace verified', codes.join(', '))
      await click('切换到 Mock')
      if (!(await page.locator('.scan').isVisible())) await click('重新检测')
      await page.locator('.agent-card').waitFor()
      await capture('codex-install')
      await checkPrompt(page, page.locator('.setup-helpers'), 'codex')
      await capture('codex-copied')
      await click('安装指引与提示词')
      const directory = page.getByRole('dialog', { name: 'Agent 安装指引' })
      await directory.waitFor()
      await capture('codex-agent-guides')
      for (const [name, product] of guides) {
        const row = directory.getByRole('group', { name, exact: true })
        await checkPrompt(page, row, product)
        await row.getByRole('button', { name: '官方文档' }).waitFor()
      }
      await directory.getByRole('button', { name: '关闭', exact: true }).click()
      console.log('Five complete Windows installation prompts verified.')
      await click('连接 Codex')
      await page.getByText('初始化完成，已接入 1 个 Agent').waitFor()
      await click('打开本地项目')
      await page.getByRole('dialog').getByText('D:\\Projects\\orbit-web', { exact: true }).click()
      await page.locator('.project-page').waitFor()
      await click('设置')
      await page.getByRole('button', { name: /Agent 与模型/ }).click()
      await click('Codex 详情')
      await page.locator('.product-models').waitFor()
      assert.equal(await page.locator('.agent-device').count(), 0)
      assert.equal(calls, 0)
      await capture('codex-settings')
      await finishSettings(page)
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      const input = await enter(page, capture)
      await capture('codex-start')
      const workspaceRow = page.locator('aside .project-row').first()
      await workspaceRow.hover()
      await workspaceRow.getByRole('combobox').click()
      await page.getByRole('option', { name: '移除', exact: true }).click()
      const removal = page.getByRole('dialog', { name: /^从 Argus 移除/ })
      await removal.waitFor()
      await capture('codex-project-remove')
      await removal.getByRole('button', { name: '取消', exact: true }).click()
      await removal.waitFor({ state: 'hidden' })
      await workspaceRow.hover()
      await workspaceRow.getByRole('combobox').click()
      await page.getByRole('option', { name: '项目设置', exact: true }).click()
      const editor = page.getByRole('dialog', { name: '项目设置', exact: true })
      assert(await editor.getByLabel('项目名称').inputValue())
      assert(await editor.locator('.project-directory span').getAttribute('title'))
      await editor.getByRole('button', { name: '更换文件夹' }).waitFor()
      const assistant = editor.getByRole('switch', { name: '项目助手' })
      assert.equal(await assistant.isChecked(), false)
      await capture('codex-project-assistant-off')
      await assistant.click()
      await editor.getByRole('combobox', { name: '助手默认 Agent' }).waitFor()
      assert.equal(
        await editor.getByRole('button', { name: '主动协助' }).getAttribute('aria-pressed'),
        'true',
      )
      await capture('codex-project-assistant-settings')
      const onDemand = editor.getByRole('button', { name: '按需响应' })
      await onDemand.click()
      assert.equal(await onDemand.getAttribute('aria-pressed'), 'true')
      await capture('codex-project-assistant-demand')
      await editor.getByRole('button', { name: '取消', exact: true }).click()
      await editor.waitFor({ state: 'hidden' })
      const picker = page.getByRole('combobox', { name: '分配模型' })
      await picker.click()
      const models = page.getByRole('listbox', { name: '分配模型' })
      const firstOption = models.getByRole('option').first()
      await firstOption.waitFor()
      assert(
        await firstOption.evaluate((el) => {
          const box = el.getBoundingClientRect()
          return el.contains(
            document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2),
          )
        }),
      )
      await capture('codex-model-menu')
      await picker.press('End')
      await picker.press('Enter')
      await models.getByRole('option', { name: /自动轮询/ }).click()
      const levels = page.locator('.model-control .dropdown-menu')
      const effort = picker.locator('.level-caption')
      const usage = page.locator('.turn-usage')
      assert.equal(await usage.innerText(), '上下文 --')
      assert.equal(await levels.getByRole('slider').count(), 0)
      assert.equal(await picker.locator('.model-caption').innerText(), 'AUTO')
      await capture('codex-effort-auto')
      const astra = models.getByTitle('gpt-6.3-astra', { exact: true })
      if (await astra.count()) {
        await astra.click()
        await levels.locator('[data-value="persistent"]').waitFor()
        const slider = levels.getByRole('slider')
        await slider.press('Home')
        await slider.press('ArrowRight')
        const first = await levels.locator('.effort-dot').first().boundingBox()
        const last = await levels.locator('.effort-dot').last().boundingBox()
        await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2)
        await page.mouse.down()
        await page.mouse.move(last.x + last.width / 2, last.y + last.height / 2, { steps: 16 })
        await page.mouse.up()
        assert.equal(await effort.innerText(), '· 持续')
        await capture('codex-effort-native')
        await levels.getByRole('button', { name: '恢复默认' }).click()
        assert.equal(await effort.innerText(), '· 默认')
      }
      await models.getByTitle('gpt-5.4', { exact: true }).click()
      const { fixedLevels } = await readEffortProbe(page, 'gpt-5.4')
      assert.equal(await effort.count(), fixedLevels ? 1 : 0)
      assert.equal(await levels.getByRole('slider').count(), fixedLevels > 1 ? 1 : 0)
      if (fixedLevels > 1) assert.equal(await effort.innerText(), '· 默认')
      // Check rendered width too. A clipped label still has the expected innerText.
      assert(
        await picker
          .locator('.dropdown-name')
          .evaluate((el) => el.clientWidth > 0 && el.scrollWidth <= el.clientWidth),
      )
      await capture('codex-context-waiting')
      assert.equal(await picker.locator('.model-caption').innerText(), 'gpt-5.4')
      await picker.press('Escape')

      await page.getByRole('combobox', { name: '添加项目' }).click()
      await page.getByRole('option', { name: '从 Agent 同步项目' }).click()
      await page.getByRole('dialog', { name: '从 Agent 同步项目' }).waitFor()
      await capture('codex-sync-projects')
      await click('取消')
      await click('项目管理')
      await page
        .getByRole('dialog', { name: '项目管理' })
        .getByRole('button', { name: '打开本地项目' })
        .click()
      const form = page.getByRole('dialog', { name: '新建项目', exact: true })
      await form.getByRole('textbox', { name: '名称' }).fill('Slate Desktop')
      await form.getByRole('button', { name: '六边形' }).click()
      assert.equal(await form.locator('.project-symbols button').count(), 6)
      await capture('codex-new-project')
      await form.getByRole('button', { name: '取消' }).click()
      await form.waitFor({ state: 'hidden' })
      await input.fill(title)
      const composer = page.locator('.composer')
      const tray = composer.locator('.attachment-tray')
      const chooseFile = page.waitForEvent('filechooser')
      await click('添加附件')
      await (
        await chooseFile
      ).setFiles([
        { name: 'login.md', mimeType: 'text/plain', buffer: Buffer.from('attachment-login') },
        { name: 'old.txt', mimeType: 'text/plain', buffer: Buffer.from('attachment-removed') },
      ])
      await click('预览 login.md')
      await page.locator('.attachment-preview pre').getByText('attachment-login').waitFor()
      await page.keyboard.press('Escape')
      await click('移除 old.txt')
      await input.evaluate((el) => {
        const data = new DataTransfer()
        data.items.add(new File(['attachment-retry'], 'retry.log', { type: 'text/plain' }))
        el.dispatchEvent(
          new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }),
        )
        const paste = new DataTransfer()
        const png = Uint8Array.from(
          atob(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          ),
          (c) => c.charCodeAt(0),
        )
        paste.items.add(new File([png], 'screen.png', { type: 'image/png' }))
        el.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData: paste, bubbles: true, cancelable: true }),
        )
      })
      await tray.locator('img').waitFor()
      assert.equal(await tray.locator('button[aria-label^="预览 "]').count(), 3)
      assert.equal(await input.inputValue(), title)
      assert.equal(calls, 0)
      await input.focus()
      await capture('codex-attachments')
      await input.press('Enter')
      await page
        .locator('[data-role=assistant]')
        .getByText('正在整理登录超时', { exact: true })
        .waitFor()
      assert.ok(attachmentDelivery)
      // Edit while the previous reply is streaming, then enqueue the latest draft.
      const defaultText = await input.evaluate((el) => el.defaultValue)
      await input.fill(queued.slice(0, 4))
      await input.press('Shift+Enter')
      assert.equal(await input.inputValue(), queued.slice(0, 4) + '\n')
      await input.press('Backspace')
      await page.keyboard.insertText(queued.slice(4))
      assert.equal(await input.inputValue(), queued)
      assert.equal(await input.evaluate((el) => el.defaultValue), defaultText)
      await input.press('Enter')
      await page.locator('.queued').getByText(queued).waitFor()
      await input.fill(guide)
      await capture('codex-stream')
      await input.press('Enter')
      await page
        .locator('.queued-message')
        .filter({ hasText: guide })
        .getByRole('button', { name: '立即引导' })
        .click()
      await page.locator('[data-role=guide]').getByText(guide).waitFor()
      release()
      await page.locator('[data-role=user]').getByText(queued).waitFor()
      await page.locator('.live-bar[data-state="ready"]').waitFor()
      assert.equal(calls, 3)
      await usage.filter({ hasText: /上下文 \d+%/ }).waitFor()
      await capture('codex-queued')
      // Inspect the native scope without renaming this fixture used by later journeys.
      await page.getByRole('combobox', { name: '会话菜单' }).click()
      await page.getByRole('option', { name: '重命名' }).click()
      const renameDialog = page.getByRole('dialog')
      const mirrorTitle = renameDialog.getByRole('checkbox', { name: /同步到原 Agent.*Codex/ })
      await renameDialog.getByText('仅在 Argus 重命名，原端标题保持不变。').waitFor()
      assert.equal(await mirrorTitle.isChecked(), false)
      await mirrorTitle.check()
      await renameDialog.getByRole('button', { name: '保存并同步' }).waitFor()
      await capture('codex-rename-scope')
      await renameDialog.getByRole('button', { name: '取消', exact: true }).click()
      assert.equal(calls, 3)
      const state = await page.evaluate(() =>
        window.wails.Call.ByName('argus.local/desktop/internal/live.Service.Snapshot'),
      )
      const current = state.Sessions[0]
      fixtureThread = current.Thread
      assert.equal(current.ProjectID, state.Projects[0].ID)
      assert.equal(current.Model, 'gpt-5.4')
      assert.equal(current.Context.Used, 46512)
      assert.ok(current.Context.Capacity > 0)
      const execution = (value) => current.Messages.find((m) => m.Text === value).ExecutionID
      assert.ok(execution(title))
      assert.equal(execution(title), execution(guide))
      assert.notEqual(execution(title), execution(queued))
      await input.fill('核对登录超时提示')
      // The two user turns surround a guidance message. Navigation must skip it.
      const previousPrompt = page.getByRole('button', { name: '上一条提问', exact: true })
      const nextPrompt = page.getByRole('button', { name: '下一条提问', exact: true })
      await previousPrompt.click()
      assert.ok(await nextPrompt.isDisabled())
      await previousPrompt.click()
      assert.ok(await previousPrompt.isDisabled())
      const centers = await page
        .locator('.questions-rail .question-step svg, .questions-rail .question-ticks i')
        .evaluateAll((items) =>
          items.map((item) => {
            const box = item.getBoundingClientRect()
            return box.left + box.width / 2
          }),
        )
      assert.ok(centers.length >= 4 && Math.max(...centers) - Math.min(...centers) < 1)
      await nextPrompt.click()
      const bubble = page.locator('[data-role=user] .user-message').filter({ hasText: queued })
      await bubble.hover()
      const editPrompt = bubble.getByRole('button', { name: '放入草稿编辑' })
      await editPrompt.hover()
      const messageBox = await bubble.boundingBox()
      const copyBox = await bubble.getByRole('button', { name: '复制问题' }).boundingBox()
      const editBox = await editPrompt.boundingBox()
      assert.ok(copyBox.y >= messageBox.y + messageBox.height && copyBox.x < editBox.x)
      assert.ok(Math.abs(editBox.x + editBox.width - messageBox.x - messageBox.width) < 1)
      await editPrompt.click()
      assert.equal(await input.inputValue(), '核对登录超时提示\n' + queued)
      await input.fill('核对登录超时提示')
      await page.locator('.question-ticks').hover()
      await page
        .locator('.question-panel [aria-current=true]')
        .filter({ hasText: queued })
        .waitFor()
      await page.locator('.back-latest').click()
      assert.equal(await input.inputValue(), '核对登录超时提示')
      assert.equal(calls, 3)
      await input.evaluate((el) => el.setSelectionRange(2, 6))
      await startSession(page)
      await input.fill('新会话的草稿')
      await page.locator('.live-history button').first().click()
      await page.locator('.write-space textarea:focus').waitFor()
      assert.deepEqual(
        await input.evaluate((el) => [
          el.value,
          el.selectionStart,
          el.selectionEnd,
          el === document.activeElement,
        ]),
        ['核对登录超时提示', 2, 6, true],
      )
      await page.locator('.project-row button:nth-child(2)').first().click()
      await page.locator('.project-page .session-row').first().waitFor()
      const columns = page.locator('.project-page .columns > span')
      assert.equal(await columns.count(), 5)
      assert.equal(await columns.last().innerText(), '操作')
      await capture('codex-project-page')
      await page.locator('.project-page .session-row').first().click()
      await click('项目管理')
      await page.locator('.live-list').waitFor()
      await capture('codex-projects')
      await page.keyboard.press('Escape')
      await page.emulateMedia({ colorScheme: 'dark' })
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
      await capture('codex-dark')
      await page.emulateMedia({ colorScheme: 'light', forcedColors: 'active' })
      await page.waitForFunction(() => matchMedia('(forced-colors:active)').matches)
      await capture('codex-system')
      await page.emulateMedia({ forcedColors: 'none', colorScheme: 'light' })
      await click('设置')
      await click('Agent 与模型')
      const dialog = page.getByRole('region', { name: '设置' })
      await click('Codex 详情')
      await dialog.locator('.product-diagnostics > summary').click()
      await dialog.getByText('流式回复', { exact: true }).waitFor()
      await capture('codex-negotiated')
      await dialog.getByLabel('搜索设置').fill('429')
      await click('返回 Agent 接入')
      await click('轮询池')
      await dialog.getByText('服务商限流', { exact: true }).waitFor()
      await capture('codex-focus-settings')
      await page.keyboard.press('Escape')
      await click('返回工作区')
      await dialog.waitFor({ state: 'hidden' })
    })
    if (checkArchive) await fixtureArchive(true)
    await run(async (page, click, capture, { home: profile }) => {
      page.setDefaultTimeout(30000)
      if (await page.locator('[data-source=mock]').count())
        await page.locator('button.mock').click()
      await click('使用默认目录')
      await page.locator('.draft .model-control').waitFor()
      await inspectEffort(page, capture, 'cold')
      const input = page.getByRole('textbox', { name: 'Codex 消息' })
      const history = page.locator('.live-history button').first()
      await history.click()
      await page.locator('[data-role=guide]').getByText(guide).waitFor()
      await inspectEffort(page, capture, 'resume')
      await startSession(page)
      await page.locator('.draft .model-control').waitFor()
      await inspectEffort(page, capture, 'after-history', true)
      await history.click()
      await page.locator('[data-role=guide]').getByText(guide).waitFor()
      const footer = page.locator('.write-space footer')
      const recover = footer.getByRole('button', { name: '恢复连接', exact: true })
      await page.locator('.composer').getByText('权限待核对', { exact: true }).waitFor()
      await recover.waitFor()
      await page.getByText('当前为本地历史，发送消息时将自动恢复连接。', { exact: true }).waitFor()
      await capture('codex-before-resume')
      if (checkArchive) {
        await recover.click()
        await page.getByRole('button', { name: '重新核对', exact: true }).waitFor()
        await capture('codex-native-status')
        assert.equal(calls, 3)
        await fixtureArchive(false)
        await click('重新核对')
        await page.locator('.live-bar[data-state="ready"]').waitFor()
        await page.getByRole('combobox', { name: '更多会话操作' }).click()
        await page.getByRole('option', { name: '断开连接' }).click()
        await recover.waitFor()
      }
      assert.equal(calls, 3)
      // Disconnect and availability are delivered separately. Enter only once the
      // original thread can auto-resume and the composer has accepted the draft.
      await page.getByText('当前为本地历史，发送消息时将自动恢复连接。', { exact: true }).waitFor()
      await input.fill(more)
      await page.locator('.write-space .composer .send[aria-label="发送"]:enabled').waitFor()
      await input.press('Enter')
      const recorded = page.locator('[data-role=user] .recorded-answers')
      await recorded.getByText('重试次数和用户提示', { exact: true }).waitFor()
      await page
        .locator('[data-role=assistant]')
        .getByText('补充检查重试次数和用户提示是否一致。')
        .waitFor()
      await page.locator('.live-bar[data-state="ready"]').waitFor()
      assert.equal(calls, 4)
      assert.equal(await page.locator('[data-role=user]').count(), 3)
      await verifyChatBody(page.locator('[data-role=user] .user-message').last())
      await verifyChatBody(page.locator('[data-role=assistant] .live-rich p').last())
      await checkPageSample(page, profile)
      await capture('codex-resume')
      await page.emulateMedia({ colorScheme: 'dark' })
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
      await capture('codex-resume-dark')
      assert.deepEqual(await recorded.locator('strong').allTextContents(), [
        '继续上次会话',
        '重试次数和用户提示',
      ])
      await recorded.getByRole('button', { name: '查看原文' }).click()
      assert.equal(await recorded.locator('code').textContent(), more)
      await recorded.getByRole('button', { name: '收起原文' }).click()
      await page.emulateMedia({ colorScheme: 'light' })
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'light')
      const grip = page.locator('.rail-grip')
      const rail = await grip.boundingBox()
      const x0 = rail.x + rail.width / 2
      const y0 = rail.y + rail.height * 0.42
      await page.mouse.move(x0, y0)
      await page.mouse.down()
      await page.mouse.move(x0 + 60, y0, { steps: 8 })
      await capture('codex-display-drag', true)
      await page.mouse.up()
      await page.waitForFunction(
        (x) => document.querySelector('aside').getBoundingClientRect().width > x + 50,
        x0,
      )
      // The same separator must work across the two settings entry points.
      const workspaceRail = page.locator('.window.live .body > aside')
      const sharedWidth = (await workspaceRail.boundingBox()).width
      await click('设置')
      const settingsRail = page.locator('.settings-page .pref-side')
      await settingsRail.waitFor()
      assert(Math.abs((await settingsRail.boundingBox()).width - sharedWidth) < 1)
      await page.mouse.move(sharedWidth, y0)
      await page.mouse.down()
      await page.mouse.move(sharedWidth - 30, y0, { steps: 6 })
      await page.mouse.up()
      const adjusted = sharedWidth - 30
      await page.waitForFunction((x) => {
        const frame = document.querySelector('.window.live')
        return (
          !frame.style.getPropertyValue('--drag-rail') &&
          Math.abs(frame.querySelector('.pref-side').getBoundingClientRect().width - x) < 1
        )
      }, adjusted)
      await click('返回工作区')
      await settingsRail.waitFor({ state: 'hidden' })
      assert(Math.abs((await workspaceRail.boundingBox()).width - adjusted) < 1)
      await click('个人资料')
      await settingsRail.waitFor()
      assert(Math.abs((await settingsRail.boundingBox()).width - adjusted) < 1)
      await grip.dblclick()
      await page.waitForFunction(
        (x) =>
          Math.abs(
            document.querySelector('.settings-page .pref-side').getBoundingClientRect().width - x,
          ) < 1,
        x0,
      )
      await click('返回工作区')
      await settingsRail.waitFor({ state: 'hidden' })
      await page.waitForFunction(
        (x) => Math.abs(document.querySelector('aside').getBoundingClientRect().width - x) < 1,
        x0,
      )
      const permissions = page
        .locator('.composer')
        .getByRole('combobox', { name: '会话权限', exact: true })
      await permissions.click()
      const policies = page.getByRole('listbox', { name: '会话权限', exact: true })
      await policies.getByRole('option', { name: /默认权限/ }).waitFor()
      await policies.getByRole('option', { name: /完全权限/ }).waitFor()
      await capture('codex-session-access')
      await permissions.press('Escape')
      await policies.waitFor({ state: 'hidden' })
      await input.fill('请先向我确认账号关联方式。')
      await input.press('Enter')
      const dock = page.locator('.write-space .live-question')
      await dock.waitFor()
      assert.equal(await dock.locator(':checked').count(), 0)
      assert.ok(await dock.getByRole('button', { name: '确认选择' }).isDisabled())
      await input.fill('保留普通草稿')
      await input.evaluate((el) => el.setSelectionRange(2, 4))
      await capture('codex-question')
      await dock.getByRole('radio').first().check()
      await dock.locator('.question-head').click()
      await dock.locator('.question-head').click()
      assert.equal(await dock.locator(':checked').count(), 1)
      await click('待处理')
      const panel = page.getByRole('region', { name: '待处理中心' })
      await panel.locator('.live-question').waitFor()
      assert.equal(await panel.locator('input:checked').count(), 1)
      await capture('codex-inbox')
      await panel.getByRole('button', { name: '确认并继续' }).click()
      await page.locator('.live-receipt').getByText('已确认', { exact: true }).waitFor()
      await page.locator('.live-bar[data-state="ready"]').waitFor()
      await page.locator('.write-space textarea:focus').waitFor()
      assert.deepEqual(
        await input.evaluate((el) => [
          el.value,
          el.selectionStart,
          el.selectionEnd,
          el === document.activeElement,
        ]),
        ['保留普通草稿', 2, 4, true],
      )
      assert.equal(calls, 6)
      await capture('codex-answer')
    })
    await run(async (page, click, capture) => {
      await enter(page)
      await page.locator('.live-history button').first().click()
      await page.locator('.live-receipt').getByText('已确认', { exact: true }).waitFor()
      await click('恢复连接')
      await page.locator('.live-bar[data-state="ready"]').waitFor()
      assert.equal(calls, 6)
      assert.equal(await page.locator('.live-receipt').count(), 1)
      assert.equal(await page.locator('[data-role=user] .recorded-answers').count(), 1)
      await capture('codex-decision-reopen')
      const { Directory } = await page.evaluate(() =>
        window.wails.Call.ByName('argus.local/desktop/internal/live.Service.Snapshot'),
      )
      const file = join(Directory, 'sum.js')
      const original = 'module.exports = (a,b) => a-b;\n'
      writeFileSync(file, original)
      writeFileSync(
        join(Directory, 'sum.test.js'),
        "require('node:test')('sum',()=>require('node:assert').strictEqual(require('./sum')(2,3),5));",
      )
      const git = (...args) => execFileSync('git', ['-C', Directory, ...args])
      git('init', '-b', 'review/demo')
      git('config', 'core.autocrlf', 'false')
      const localOrigin = join(home, 'origin.git')
      git('init', '--bare', localOrigin)
      git('remote', 'add', 'origin', localOrigin)
      git('add', 'sum.js', 'sum.test.js')
      git(
        '-c',
        'user.name=Argus',
        '-c',
        'user.email=argus@example.invalid',
        'commit',
        '-m',
        'baseline',
      )
      const input = page.getByRole('textbox', { name: 'Codex 消息' })
      // Same registered workspace and restored thread, through the real Wails bridge.
      const promptBefore = await input.inputValue()
      await input.fill('请检查 @sum')
      const fileMenu = page.locator('.reference-options[data-key="@"]')
      await fileMenu.getByRole('option').filter({ hasText: 'sum.js' }).first().waitFor()
      await capture('codex-input-files')
      await input.press('Enter')
      const selectedFile = page.locator('.reference-chips button').filter({ hasText: 'sum.js' })
      await selectedFile.waitFor()
      await input.fill('请检查加法函数的实现。')
      await capture('codex-input-picked')
      await selectedFile.click()
      await input.fill(promptBefore)
      // Seed an existing proposal through the host to exercise review and approval.
      assert.equal(await page.getByRole('button', { name: '提出修改方案' }).count(), 0)
      await page.evaluate(async () => {
        const service = 'argus.local/desktop/internal/live.Service.'
        const snap = await window.wails.Call.ByName(service + 'Snapshot')
        const id = document.querySelector('aside .thread.active[data-record]').dataset.record
        const a = snap.Sessions.find((s) => s.ID === id)
        await window.wails.Call.ByName(service + 'Dispatch', {
          ID: crypto.randomUUID(),
          Action: 'send',
          Agent: 'codex',
          Text: '修正求和方法。',
          EditPath: 'sum.js',
          Program: a.Program,
          Session: id,
          ProjectID: a.ProjectID,
          Directory: a.Directory,
        })
      })
      await page.getByText('确认修改方案 v1').waitFor()
      await page.getByRole('textbox', { name: '调整方案' }).fill('保持原函数的两个入参。')
      await capture('codex-revision')
      await click('发送调整')
      await page.getByText('确认修改方案 v2').waitFor()
      assert.equal(readFileSync(file, 'utf8'), original)
      await click('文件变更')
      await page.locator('.live-diff .added').waitFor()
      await click('放大查看')
      await capture('codex-diff-wide')
      await click('退出放大')
      await click('标记已查看')
      await capture('codex-proposal')
      await click('开始修复')
      await page.getByText('允许在此项目运行测试吗？').waitFor()
      await click('待处理')
      await page
        .getByRole('region', { name: '待处理中心' })
        .getByText('允许在此项目运行测试吗？')
        .waitFor()
      await capture('codex-command')
      await page
        .getByRole('region', { name: '待处理中心' })
        .getByRole('button', { name: '仅允许本次' })
        .click()
      await page
        .locator('[data-role=result]')
        .getByText(/测试通过/)
        .waitFor()
      await click('验证输出')
      await page.locator('.live-diff .verify-log pre').waitFor()
      assert.equal(readFileSync(file, 'utf8'), 'module.exports = (a,b) => a+b;\n')
      assert.equal(calls, 8)
      await capture('codex-verified')
      await click('查看代码')
      await page.locator('.source-viewport .source-row').first().waitFor()
      await capture('codex-code')
      await click('关闭代码')
      await click('执行记录')
      await page.locator('.execution-records strong', { hasText: '验证通过' }).first().waitFor()
      await capture('codex-records')
      await page.keyboard.press('Escape')
      await page.locator('.execution-records').waitFor({ state: 'detached' })
      if (await page.locator('.live-diff').count()) await click('关闭差异')
      await click('会话操作')
      await click('切换 Agent')
      await page.locator('.transfer-review .handoff-sections').waitFor()
      await capture('codex-transfer')
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({ state: 'detached' })
      await input.fill('保留当前草稿')
      await page.getByRole('button', { name: '会话操作' }).click({ modifiers: ['Control'] })
      await click('git mr')
      await page.getByLabel('Git 目标分支', { exact: true }).fill('develop')
      await page.getByRole('checkbox', { name: /提交前同步/ }).check()
      await page.locator('.submit-plan summary').click()
      await page.locator('.submit-plan .prompt-text').filter({ hasText: 'git mr' }).waitFor()
      await capture('codex-git-preview')
      await click('仅保存配置')
      await page.getByRole('dialog').waitFor({ state: 'detached' })
      assert.equal(await input.inputValue(), '保留当前草稿')
    })
    await run(async (page, click, capture) => {
      const draft = await enter(page)
      await draft.fill('检查登录超时问题，补充回归测试。')
      const isolate = page.getByRole('checkbox', { name: '使用独立工作区', exact: true })
      await isolate.check()
      await capture('codex-direct')
      await page.locator('.live-history button').first().click()
      await click('执行记录')
      const records = page.locator('.execution-records')
      await records.getByText(/sum.js · v2 .*退出码 0/).waitFor()
      assert.equal(await records.getByText('验证通过', { exact: true }).count(), 1)
      await records.getByText('查看来源').first().click()
      await records
        .getByText(/^轮次 /)
        .first()
        .waitFor()
      assert.equal(
        await records
          .locator('details[open] .record-source[open] p')
          .filter({ hasText: /^轮次 / })
          .count(),
        2,
      )
      assert.equal(calls, 8)
      await capture('codex-records-reopen')
      await page.keyboard.press('Escape')
      await page.locator('.execution-records').waitFor({ state: 'detached' })
    })
    await run(async (page, click, capture, { home: profile }) => {
      await enter(page)
      const captureBot = async (name) => {
        for (const colorScheme of ['dark', 'light']) {
          await page.emulateMedia({ colorScheme })
          await page.waitForFunction(
            (theme) => document.documentElement.dataset.theme === theme,
            colorScheme,
          )
          if (name === 'codex-bot-scope') {
            const fits = await page.locator('.delivery-approval').evaluate((form) => {
              const footer = form.nextElementSibling
              const bounds = (el) => el.getBoundingClientRect()
              const note = bounds(footer.querySelector('small'))
              const action = bounds(footer.querySelector('button.primary'))
              const panel = bounds(form)
              form.scrollTop = form.scrollHeight
              const last = bounds(form.querySelector('.task-executor:last-child code'))
              form.scrollTop = 0
              return (
                form.scrollWidth <= form.clientWidth &&
                last.bottom <= panel.bottom + 1 &&
                last.top >= panel.top &&
                panel.bottom <= note.top + 1 &&
                note.bottom <= action.top &&
                action.bottom <= innerHeight
              )
            })
            assert.ok(fits, 'All branches and the authorization note must remain readable')
          }
          await capture(colorScheme === 'light' ? name : name + '-dark')
        }
      }
      await click('我的 Bot')
      await click('新建 Bot')
      await page.getByLabel('Bot 名称').fill('巡检助手')
      const toggle = page.getByRole('switch', { name: '主动工作' })
      for (const checked of [false, true, false]) {
        if (checked) await toggle.click()
        else if (await toggle.isChecked()) await toggle.press('Space')
        await page.waitForTimeout(300)
        const geometry = await toggle.evaluate((el) => {
          const a = el.getBoundingClientRect(),
            b = el.firstElementChild.getBoundingClientRect(),
            scale = a.width / 40
          return [a.height, b.width, b.height, b.left - a.left, b.top - a.top].map((v) =>
            Math.round(v / scale),
          )
        })
        assert.equal(await toggle.isChecked(), checked)
        assert.deepEqual(geometry, [22, 16, 16, checked ? 21 : 3, 3])
        if (checked) await capture('codex-bot-toggle-on')
      }
      await capture('codex-bot-ucd-create')
      for (const [name, shot] of [
        ['绑定项目', 'codex-bot-project-choices'],
        ['主控 Agent', 'codex-bot-host-choices'],
      ]) {
        if (name === '主控 Agent') await click('执行配置')
        const trigger = page.getByRole('combobox', { name, exact: true })
        await trigger.click()
        const choices = page.getByRole('listbox', { name, exact: true })
        await choices.waitFor()
        assert.ok((await choices.boundingBox()).width >= (await trigger.boundingBox()).width)
        assert.ok(
          await choices
            .locator('.option-label, small')
            .evaluateAll((items) =>
              items.every(
                (e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight,
              ),
            ),
        )
        await capture(shot)
        await trigger.press('Escape')
        await choices.waitFor({ state: 'hidden' })
        if (name === '主控 Agent')
          await page
            .getByRole('dialog', { name: '执行配置' })
            .getByRole('button', { name: '完成', exact: true })
            .click()
      }
      await page.getByText('高级选项', { exact: true }).click()
      assert.ok(
        await page.locator('.bot-editor + .review-actions').evaluate((el) => {
          const area = el.closest('dialog').getBoundingClientRect()
          return [...el.querySelectorAll('button')].every((b) => {
            const r = b.getBoundingClientRect()
            return r.top >= area.top && r.bottom <= area.bottom && r.right <= area.right
          })
        }),
        'Bot form actions must remain visible when advanced options expand',
      )
      await capture('codex-bot-create')
      await page.getByRole('button', { name: '选择工具', exact: true }).click()
      const grants = page.getByRole('dialog', { name: '选择主控 MCP 工具' })
      await grants.getByRole('button', { name: '读取 notes 工具清单' }).click()
      const tools = grants.getByRole('checkbox')
      await tools.nth(2).waitFor()
      await tools.first().click()
      await tools.nth(2).click()
      await capture('codex-bot-tool-picker')
      await grants.getByRole('button', { name: '完成选择' }).click()
      await grants.waitFor({ state: 'detached' })
      await capture('codex-bot-tool-selected')
      await page.getByRole('button', { name: /固定规则/ }).click()
      await capture('codex-bot-permissions')
      await click('返回创建')
      await click('子 Agent')
      await capture('codex-bot-role')
      await click('创建并授权')
      const draft = page.getByLabel('任务目标', { exact: true })
      await page.locator('.bot-cards button').first().waitFor()
      await capture('codex-bot-ucd-empty')
      await draft.fill('原草稿')
      await page.locator('.bot-cards button').first().click()
      assert.match(await draft.inputValue(), /^原草稿\n并行分析/)
      await click('编辑示例')
      await page.getByRole('button', { name: '下移' }).first().click()
      await click('保存')
      await page.getByRole('dialog').waitFor({ state: 'detached' })
      await page.locator('.crumbs').filter({ hasText: '我的 Bot › 巡检助手' }).waitFor()
      assert.equal(await page.locator('aside .active').count(), 1)
      assert.match(await page.locator('aside .active').innerText(), /我的 Bot/)
      await capture('codex-bot-home')
      await click('更多操作')
      await page
        .locator('.project-bots .bot-options')
        .getByRole('button', { name: '历史对话', exact: true })
        .click()
      await capture('codex-bot-history')
      await click('关闭面板')
      await click('更多操作')
      await verifyBotMenu(page, capture, false)
      await page.locator('.bot-options').getByRole('button', { name: '执行配置' }).click()
      const modelSettings = page.getByRole('dialog', { name: '执行配置' })
      await modelSettings.getByRole('combobox', { name: '主控模型', exact: true }).waitFor()
      await modelSettings.getByRole('combobox', { name: '默认执行 Agent', exact: true }).waitFor()
      await capture('codex-bot-models')
      await modelSettings.getByRole('button', { name: '取消', exact: true }).click()
      await modelSettings.waitFor({ state: 'detached' })
      await click('更多操作')
      await page
        .locator('.bot-options')
        .getByText(/主控 MCP 工具/)
        .click()
      const manage = page.getByRole('dialog', { name: '管理主控 MCP 工具' })
      await manage.getByRole('button', { name: '读取 notes 工具清单' }).click()
      await manage.locator('section [role=checkbox]').nth(2).waitFor()
      assert.equal(await manage.locator('section [aria-checked=true]').count(), 2)
      await capture('codex-bot-tool-manage')
      await manage.getByRole('button', { name: '清空选择' }).click()
      await manage.getByRole('button', { name: '保存更改' }).click()
      await manage.waitFor({ state: 'detached' })
      await click('返回全部 Bot')
      await page.getByText('并发 0/3').waitFor()
      assert.ok(
        await page
          .locator('.bot-more')
          .first()
          .evaluate((el) => {
            const tile = el.parentElement.querySelector('.wb-tile').getBoundingClientRect()
            const r = el.getBoundingClientRect()
            return (
              r.right <= tile.right &&
              r.left > tile.left &&
              r.top >= tile.top &&
              r.bottom <= tile.bottom
            )
          }),
        'More actions must stay inside the Bot card',
      )
      await capture('codex-bot-gallery')
      await click('巡检助手 更多')
      const concurrency = page.getByRole('combobox', { name: '任务并发数' })
      await concurrency.click()
      const concurrencyMenu = page.locator('.bot-options .dropdown-menu')
      await concurrencyMenu.waitFor()
      assert.deepEqual(await concurrencyMenu.getByRole('option').allTextContents(), [
        '1',
        '2',
        '3',
        '4',
        '5',
        '6',
        '7',
        '8',
      ])
      assert.equal(await concurrencyMenu.locator('.dropdown-heading').count(), 0)
      assert(
        await concurrencyMenu.evaluate((el) => {
          const panel = el.getBoundingClientRect()
          const trigger = el.parentElement
            .querySelector('.dropdown-trigger')
            .getBoundingClientRect()
          return (
            Math.min(Math.abs(panel.right - trigger.right), Math.abs(panel.left - trigger.left)) <
              1 &&
            Math.abs(panel.top - trigger.bottom - 6) < 1 &&
            panel.left >= 7.5 &&
            panel.right <= innerWidth - 7.5 &&
            panel.bottom <= innerHeight - 7.5
          )
        }),
      )
      await capture('codex-concurrency')
      await concurrency.press('End')
      await concurrencyMenu.locator('[role=option].highlighted').filter({ hasText: '8' }).waitFor()
      await concurrency.press('Escape')
      await concurrencyMenu.waitFor({ state: 'detached' })
      await concurrency.click()
      for (const limit of ['2', '5', '3']) {
        await concurrencyMenu.getByRole('option', { name: limit, exact: true }).click()
        await concurrency.filter({ hasText: '任务并发数 ' + limit }).waitFor()
        if (limit !== '3') {
          await concurrency.click()
          await concurrencyMenu.waitFor()
          assert.deepEqual(
            await concurrencyMenu.locator('[aria-selected=true]').allTextContents(),
            [limit],
          )
        }
      }
      await concurrency.filter({ hasText: '任务并发数 3' }).waitFor()
      await click('巡检助手 更多')
      await click('打开 巡检助手')
      assert.match(await draft.inputValue(), /^原草稿/)
      await click('设置')
      await click('Agent 与模型')
      await click('轮询池')
      const pool = page.locator('.rotation-list')
      await pool.getByRole('switch', { name: 'gpt-5.4', exact: true }).waitFor()
      const switches = pool.getByRole('switch')
      assert.ok((await switches.count()) >= 2)
      await switches.nth(1).uncheck()
      assert.equal(await switches.nth(1).isChecked(), false)
      await switches.nth(1).check()
      await pool.evaluate((e) => {
        e.scrollTop = 0
      })
      await capture('codex-agent-pool')
      await capture('codex-bot-pool')
      await finishSettings(page)
      await page.getByRole('dialog').waitFor({ state: 'detached' })
      await draft.fill('#1050 搜索\n#1051 上传\n#1052 分页\n#1053 订单\n#1054 提交\n#1055 返回搜索')
      const beforeFiles = await draft.inputValue()
      const picker = page.waitForEvent('filechooser')
      await page.locator('.bot-input .attach').click()
      await (
        await picker
      ).setFiles([
        {
          name: 'notes.md',
          mimeType: 'text/markdown',
          buffer: Buffer.from('# controller-markdown'),
        },
        { name: 'details.txt', mimeType: 'text/plain', buffer: Buffer.from('controller-text') },
        { name: 'skip.txt', mimeType: 'text/plain', buffer: Buffer.from('removed-material') },
      ])
      await click('预览 notes.md')
      const preview = page.getByRole('dialog', { name: '附件预览' })
      await preview.getByText('# controller-markdown').waitFor()
      await preview.getByRole('button', { name: '关闭' }).click()
      await click('移除 skip.txt')
      assert.equal(await draft.inputValue(), beforeFiles)
      assert.equal(calls, 8)
      await click('发送消息')
      await page.getByText('6 条来源 · 4 项任务').waitFor()
      assert.ok(botMaterials)
      assert.equal(await page.locator('.bot-input .attachment-tray').count(), 0)
      await draft.fill('拆分订单')
      await page.keyboard.insertText('和提交')
      assert.equal(await draft.inputValue(), '拆分订单和提交')
      await draft.press('Enter')
      await page.getByText('6 条来源 · 5 项任务').waitFor()
      await page.getByRole('button', { name: '派发 5 项分析' }).waitFor()
      await capture('codex-bot-proposal')
      await click('核对授权')
      const goals = page.getByRole('group', { name: '本次目标' })
      assert.equal(
        await goals.getByRole('button', { name: '只分析' }).getAttribute('aria-pressed'),
        'true',
      )
      await goals.getByRole('button', { name: '修复并验证' }).click()
      const ceiling = page.getByRole('combobox', { name: '交付去向' })
      assert.match(await ceiling.innerText(), /保留在工作树/)
      await ceiling.click()
      await capture('codex-scope-menu')
      await page.getByRole('option', { name: '创建 MR', exact: true }).click()
      await page.getByRole('textbox', { name: '目标分支', exact: true }).fill('release/next')
      await page.locator('.delivery-origin').filter({ hasText: 'origin.git' }).waitFor()
      await captureBot('codex-bot-scope')
      assert.equal(await page.locator('.delivery-sources code').count(), 5)
      await click('确认并派发 5 项')
      await page.locator('.work-card').waitFor()
      await capture('codex-bot-ucd-running')
      const record = page.locator('details.work-details:not([open]) > summary')
      if (await record.isVisible()) await record.click()
      await click('展开任务')
      await page.locator('.delegate-overview').filter({ hasText: '按任务授权' }).waitFor()
      await capture('codex-bot-plan')
      await page.locator('.bot-question').getByText('人工审核').waitFor()
      await captureBot('codex-bot-question')
      await page.locator('.bot-question').getByText('人工审核').click()
      await click('待处理')
      await page
        .getByRole('region', { name: '待处理中心' })
        .locator('.inbox-detail')
        .getByText('退款方式？')
        .first()
        .waitFor()
      await capture('codex-bot-rule')
      await page
        .getByRole('region', { name: '待处理中心' })
        .getByRole('button', { name: '确认并继续' })
        .click()
      await page.getByRole('region', { name: '待处理中心' }).waitFor({ state: 'detached' })
      await page
        .locator('.bot-task')
        .getByText(/退款方式.*人工审核/)
        .first()
        .waitFor({ state: 'attached' })
      assert.equal(await page.getByRole('button', { name: '开始分析' }).count(), 0)
      await page.locator('.bot-waiting').waitFor()
      await captureBot('codex-bot-waiting')
      const followProgress = page.getByLabel('任务目标', { exact: true })
      await followProgress.fill('现在还有哪些任务在执行？')
      await followProgress.press('Enter')
      await page.locator('.bot-text').filter({ hasText: '已按当前快照核对进度' }).last().waitFor()
      await capture('codex-bot-live-progress')
      await click('查看全部结果')
      const waitReports = async (count) =>
        page.waitForFunction(
          (n) =>
            (
              document
                .querySelector('.bot-export')
                ?.textContent.match(/已核对来源并完成只读分析/g) ?? []
            ).length === n,
          count,
          { timeout: 60000 },
        )
      await waitReports(3)
      await capture('codex-report-progress')
      finishBatch()
      await waitReports(5)
      await page.getByText('已完成分析', { exact: true }).waitFor({ timeout: 60000 })
      assert.match(await page.locator('.bot-export').innerText(), /批次修订 \d+/)
      await page
        .locator('.bot-export')
        .getByText(/已核对来源/)
        .or(page.locator('.bot-export', { hasText: '已核对来源' }))
        .first()
        .waitFor()
      await capture('codex-bot-results')
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({ state: 'detached' })
      await page.locator('.bot-insight').last().waitFor()
      await page.locator('.bot-insight').last().scrollIntoViewIfNeeded()
      assert.equal(await page.locator('.bot-insight [data-kind=decision]').count(), 5)
      await captureBot('codex-bot-summary')
      await click('核对交付结果')
      const editTasks = page.getByRole('dialog', { name: '交付结果', exact: true })
      await editTasks.getByText('release/next', { exact: false }).first().waitFor()
      assert.equal(await editTasks.locator('.bt-result').count(), 5)
      assert.equal(await editTasks.getByRole('textbox').count(), 0)
      await captureBot('codex-bot-modifications')
      await page.keyboard.press('Escape')
      await editTasks.waitFor({ state: 'detached' })
      await page
        .locator('.project-bots > .review-bar')
        .getByRole('button', { name: '项目任务' })
        .click()
      await page.locator('.bot-drawer').getByRole('button', { name: '活动记录' }).click()
      await page.locator('.bot-events article').first().waitFor()
      await capture('codex-bot-activity')
      await click('关闭面板')
      await page.locator('.bot-task summary').first().click()
      const detail = page.locator('.bot-task').first()
      assert.equal(await detail.locator('.source-checks dd').count(), 2)
      await detail.locator('.delegate-binding').scrollIntoViewIfNeeded()
      await capture('codex-bot-receipt')
      const answer = detail.locator('.live-rich')
      await answer.locator('pre code').filter({ hasText: 'restore(filter)' }).waitFor()
      await answer.locator('.inline-figure img').waitFor({ state: 'attached' })
      const expected = await answer.innerHTML()
      for (const selector of ['h2', 'h3', 'ol li', 'table td', 'p'])
        assert.ok(await answer.locator(selector).count())
      await answer.scrollIntoViewIfNeeded()
      await capture('codex-task-rich')
      await page.locator('.bot-task').first().getByRole('button', { name: '打开来源会话' }).click()
      const assignment = page.locator('.dispatch-summary')
      await assignment.getByText('Bot 派发', { exact: true }).waitFor()
      assert.doesNotMatch(await assignment.innerText(), /依赖结论 null/)
      const original = page.locator('.live-rich').filter({ hasText: '已核对来源' }).first()
      await original.locator('pre code').filter({ hasText: 'restore(filter)' }).waitFor()
      const plot = original.locator('.inline-figure img')
      await plot.waitFor({ state: 'attached' })
      assert.equal(await original.innerHTML(), expected)
      await capture('codex-dispatch')
      // Re-resolve after streaming Markdown replaces the image element.
      await plot.evaluate(async (img) => {
        img.scrollIntoView({ block: 'center' })
        await img.decode()
      })
      await plot.waitFor({ state: 'visible' })
      await capture('codex-rich')
      const menu = page.getByRole('combobox', { name: '会话菜单' })
      await menu.click()
      await capture('codex-session-menu')
      await page.getByRole('option', { name: '重命名' }).click()
      await page.getByLabel('会话名称').fill('恢复搜索条件')
      await page.getByRole('dialog').getByRole('button', { name: '确认', exact: true }).click()
      await menu.filter({ hasText: '恢复搜索条件' }).waitFor()
      await menu.click()
      await page.getByRole('option', { name: '置顶会话' }).click()
      await page.locator('aside .pinned-threads .thread.active').waitFor()
      await click('搜索')
      await page.getByLabel('跨项目搜索').fill('#1055')
      const hit = page.locator('.catalog-results button').filter({ hasText: '恢复搜索条件' })
      await hit.filter({ hasText: '#1055' }).waitFor()
      await capture('codex-catalog-search')
      await hit.click()
      await assignment.getByText('Bot 派发', { exact: true }).waitFor()
      assert.equal(calls, 15)
      const first = await page.locator('aside .thread.active').getAttribute('data-record')
      const second = await page.evaluate(async (id) => {
        const service = 'argus.local/desktop/internal/live.Service.'
        const snap = await window.wails.Call.ByName(service + 'Snapshot')
        const a = snap.Sessions.find((s) => s.ID === id)
        const b = snap.Sessions.find(
          (s) =>
            s.ID !== id &&
            s.ProjectID === a.ProjectID &&
            !s.TaskID &&
            !s.Archived &&
            !s.History &&
            !s.Imported &&
            !s.ExecutionID,
        )
        await window.wails.Call.ByName(service + 'OrganizeSession', b.ID, 'rename', a.Title)
        return b.ID
      }, first)
      const row = page
        .locator('aside .thread[data-record="' + second + '"]')
        .filter({ hasText: '恢复搜索条件' })
      const pins = page.locator('aside .pinned-threads')
      await pins.locator('.thread.active').waitFor()
      await row.hover()
      await row.locator('..').locator('button[title="置顶"]').click()
      await pins.locator('[data-record="' + second + '"]').waitFor()
      assert.equal(await row.count(), 1)
      assert.equal(await pins.locator('.thread.active').getAttribute('data-record'), first)
      await row.hover()
      await capture('codex-pinned', true)
      await row.locator('..').locator('button[title="取消置顶"]').click()
      await page.locator('.live-history [data-record="' + second + '"]').waitFor()
      await row.hover()
      await row.locator('..').getByRole('combobox').click()
      const archive = page.getByRole('option', { name: '归档会话', exact: true })
      await archive.waitFor()
      await capture('codex-side-menu', true)
      await page.keyboard.press('Escape')
      await row.hover()
      await row.locator('..').locator('button[title="归档"]').click()
      const confirmation = page.getByRole('dialog', { name: '归档会话', exact: true })
      await confirmation.getByText(/将在 Argus 和 Codex 中同时归档/).waitFor()
      const bounds = await confirmation.locator('header').evaluate((header) => {
        const close = header.querySelector('button').getBoundingClientRect()
        const title = header.querySelector('h2').getBoundingClientRect()
        return [close.width, close.height, title.height < 32, title.right < close.left]
      })
      assert.deepEqual(bounds, [28, 28, true, true])
      await capture('codex-sync-archive')
      await confirmation.getByRole('button', { name: '取消', exact: true }).click()
      await confirmation.waitFor({ state: 'hidden' })
      assert.equal(
        await page.locator('aside .thread').filter({ hasText: '恢复搜索条件' }).count(),
        2,
      )
      await row.click({ button: 'right' })
      await archive.click()
      await confirmation.getByRole('button', { name: '确认', exact: true }).click()
      await row.waitFor({ state: 'detached' })
      assert.equal(await page.locator('aside .thread.active').getAttribute('data-record'), first)
      assert.equal(
        await page
          .locator('aside .tree')
          .getByText(/已归档/)
          .count(),
        0,
      )
      await click('归档与回收')
      await page
        .locator('.storage-filters button')
        .filter({ hasText: /已归档 1/ })
        .click()
      await page.getByLabel('搜索会话或分支').fill('恢复搜索条件')
      await page
        .getByText(/同时恢复 Argus 和 Codex/)
        .first()
        .waitFor()
      await click('恢复此会话')
      await row.waitFor()
      await page.locator('.space-page').waitFor({ state: 'hidden' })
      await click('我的 Bot')
      await click('打开 巡检助手')
      await page.locator('.crumbs').filter({ hasText: '我的 Bot › 巡检助手' }).waitFor()
      await click('更多操作')
      await page.locator('.project-bots .bot-options').getByText('回收空间').waitFor()
      await verifyBotMenu(page, capture, true)
      await click('更多操作')
      await page
        .locator('.project-bots > .review-bar')
        .getByRole('button', { name: '开始新对话', exact: true })
        .click()
      await page.locator('.project-bots .relay-welcome').waitFor()
      await page.getByLabel('任务目标', { exact: true }).fill('前一批的分析进度如何？')
      await page.getByLabel('任务目标', { exact: true }).press('Enter')
      await page.locator('.bot-text').filter({ hasText: '项目任务记录' }).first().waitFor()
      const progress = page.locator('.bot-query-results').last()
      assert.equal(await progress.locator(':scope > div').count(), 5)
      assert.doesNotMatch(await progress.innerText(), /```|## 核对结果/)
      const positions = await progress
        .locator(':scope > div')
        .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top))
      assert.ok(positions.every((y, i) => i === 0 || y > positions[i - 1]))
      await capture('codex-bot-progress')
      await page
        .locator('.project-bots > .review-bar')
        .getByRole('button', { name: '开始新对话', exact: true })
        .click()
      await page.locator('.project-bots .relay-welcome').waitFor()
      const botSend = async (text) => {
        const prompt = page.getByLabel('任务目标', { exact: true })
        await prompt.fill(text)
        await prompt.press('Enter')
      }
      await botSend(
        '先看看这两张单有没有重复，告诉我有哪些可用执行者，暂时别派任务。\n25761001 从详情返回列表丢失筛选条件\n25761006 返回列表后搜索条件清空',
      )
      const fragment = page.locator('.bot-text.bot-stream')
      await fragment.getByRole('heading', { name: '两张单可以合并排查' }).waitFor()
      assert.equal(await fragment.locator('strong').innerText(), '从详情返回列表')
      await page.locator('.bot-tool-trace').filter({ hasText: 'list_agents' }).first().waitFor()
      await verifyChatBody(page.locator('.bot-user').last())
      await verifyChatBody(fragment.locator('strong'))
      await capture('codex-bot-stream')
      finishDiscussion()
      const answerMD = page
        .locator('.bot-text:not(.bot-stream)')
        .filter({ hasText: '两张单可以合并排查' })
      await answerMD.locator('.message-block').waitFor()
      assert.equal(await answerMD.count(), 1)
      assert.equal(await answerMD.locator('tbody tr').count(), 2)
      assert.equal(await answerMD.locator('ol li').count(), 2)
      await verifyChatBody(answerMD.locator('ol li').first())
      assert.match(await answerMD.locator('blockquote').innerText(), /同一根因/)
      assert.equal(await answerMD.getByRole('button', { name: '复制代码' }).count(), 1)
      const bubble = page.locator('.bot-bubble').filter({ has: answerMD })
      await bubble.getByRole('button', { name: '复制 Markdown' }).click()
      await bubble.getByRole('button', { name: '已复制' }).waitFor()
      assert.equal(
        (await page.evaluate(() => window.wails.Clipboard.Text())).replaceAll('\r\n', '\n'),
        reply,
      )
      await bubble.getByRole('button', { name: '复制 Markdown' }).waitFor()
      await answerMD.locator('h2').evaluate((el) => el.scrollIntoView({ block: 'start' }))
      await capture('codex-bot-markdown')
      await answerMD.locator('.message-block').evaluate((el) => el.scrollIntoView({ block: 'end' }))
      await capture('codex-bot-markdown-code')
      await botSend('确认下发')
      await page.locator('.bot-plan').getByText('2 条来源 · 1 项任务').waitFor()
      await botSend('照刚刚那份安排去查吧')
      await page.locator('.bot-plan').getByText('已完成分析', { exact: true }).first().waitFor()
      await page.locator('.bot-summary').last().waitFor()
      assert.equal(calls, 18)
      await page.locator('.bot-tool-trace').filter({ hasText: 'dispatch_tasks' }).last().waitFor()
      await capture('codex-bot-text-dispatch')
      await botSend('再补一个复现条件，25761001 在第二页返回也能复现')
      await page.locator('.bot-tool-trace').filter({ hasText: 'continue_task' }).last().waitFor()
      await page.locator('.bot-text').filter({ hasText: '已关联原任务' }).last().waitFor()
      await capture('codex-bot-follow')
      const freshTopic = async () => {
        await page
          .locator('.project-bots > .review-bar')
          .getByRole('button', { name: '开始新对话', exact: true })
          .click()
        await page.locator('.project-bots .relay-welcome').waitFor()
      }
      await freshTopic()
      await botSend('请独立排查 25761008 导出超时')
      await page.locator('.bot-insight').last().waitFor()
      await page.locator('.bot-insight button').first().scrollIntoViewIfNeeded()
      await capture('codex-bot-independent')
      for (const method of ['button', 'text', 'review']) {
        await freshTopic()
        assigned.length = 0
        reviewReceipt = method === 'review'
        expectRequest = method !== 'button'
        await botSend(fiveIssues)
        const card = page.locator('.bot-plan').last()
        await card.getByRole('button', { name: '调整分工', exact: true }).click()
        assert.equal(assigned.length, 0)
        await card.getByLabel('选择消息通知').uncheck()
        await card.getByLabel('选择报表排序').uncheck()
        const send = card.getByRole('button', { name: '派发 3 项分析', exact: true })
        await send.waitFor()
        if (method === 'button') await send.click()
        else await botSend(selectedRequest)
        const receipts = page.locator('.bot-summary').last()
        await receipts
          .locator('.bot-insight .live-rich strong')
          .filter({ hasText: '排查起点' })
          .first()
          .waitFor()
        const layout = await receipts
          .locator('.bot-finding')
          .first()
          .evaluate((row) => {
            const rect = (selector) => row.querySelector(selector).getBoundingClientRect()
            const text = rect('.live-rich p')
            return {
              offset: Math.abs(text.top - rect('.finding-kind').top),
              inline: rect('.finding-sources').top < rect('.live-rich p:last-of-type').bottom,
              lines: new Set(
                [...row.querySelectorAll('.finding-sources button')].map((b) => b.offsetTop),
              ).size,
              lineHeight: getComputedStyle(row.querySelector('.live-rich')).lineHeight,
              receiptHeight: getComputedStyle(
                row.closest('.bot-summary').querySelector('.bot-excerpt .live-rich'),
              ).lineHeight,
            }
          })
        assert.ok(layout.offset < 9 && layout.inline, JSON.stringify(layout))
        assert.equal(layout.lines, 1)
        assert.equal(layout.lineHeight, layout.receiptHeight)
        await verifyChatBody(receipts.locator('.bot-finding .live-rich p').first())
        await verifyChatBody(receipts.locator('.bot-excerpt .live-rich p').first())
        assert.match(await receipts.innerText(), /已核对 3 项执行回执，另有 2 项未执行/)
        assert.equal(await receipts.locator('.receipt-title').count(), 3)
        assert.equal(
          await receipts
            .locator('.bot-finding:has([data-kind=noted]) .finding-sources button')
            .count(),
          reviewReceipt ? 2 : 3,
        )
        assert.match(await receipts.innerText(), /用户暂缓 2 项/)
        assert.deepEqual(assigned.slice().sort(), ['25761011', '25761012', '25761013'])
        if (reviewReceipt) {
          assert.match(
            await card.locator('.delegate-overview').textContent(),
            /已分析 2 · 暂缓 2 · 分析待核对 1/,
          )
          assert.match(await receipts.locator('.bot-insight').innerText(), /分析待核对/)
          await card.getByRole('button', { name: '查看全部结果' }).click()
          await page.locator('.bot-export').filter({ hasText: '分析待核对' }).waitFor()
          await capture('codex-analysis-preview')
          await page.keyboard.press('Escape')
          await page.getByRole('dialog').waitFor({ state: 'detached' })
        } else {
          assert.match(await card.locator('.delegate-overview').textContent(), /已分析 3 · 暂缓 2/)
        }
        await receipts.locator('.bot-insight').scrollIntoViewIfNeeded()
        await capture('codex-bot-selected-' + method)
      }
      await click('更多操作')
      await page
        .locator('.project-bots .bot-options')
        .getByRole('button', { name: '历史对话', exact: true })
        .click()
      await page.locator('.bot-drawer button').filter({ hasText: '#1050' }).last().waitFor()
      await capture('codex-bot-reopen')
      await page.locator('.bot-drawer button').filter({ hasText: '#1050' }).last().click()
      await page.locator('.bot-summary').last().waitFor()
      await freshTopic()
      await click('更多操作')
      await page
        .locator('.project-bots .bot-options')
        .getByRole('button', { name: '历史对话', exact: true })
        .click()
      const topics = page.locator('.bot-drawer .topic-row')
      const remove = topics.first().getByRole('button', { name: '删除对话 · 新对话', exact: true })
      await remove.waitFor()
      const countBeforeRemoval = await topics.count()
      await remove.click()
      const removeDialog = page.getByRole('dialog', { name: '删除对话', exact: true })
      await removeDialog.waitFor()
      await capture('codex-bot-delete')
      await removeDialog.getByRole('button', { name: '取消', exact: true }).click()
      assert.equal(await topics.count(), countBeforeRemoval)
      await remove.click()
      await removeDialog.getByRole('button', { name: '确认删除', exact: true }).click()
      await removeDialog.waitFor({ state: 'detached' })
      assert.equal(await topics.count(), countBeforeRemoval - 1)
      await page.locator('.bot-drawer').getByRole('button', { name: '关闭面板' }).click()
      await click('更多操作')
      await page.locator('.project-bots').getByText('回收空间', { exact: true }).click()
      await page.locator('.archive-project .storage-entry').first().waitFor()
      await capture('codex-archive')
      await page.keyboard.press('Escape')
      await page.locator('.space-page').waitFor({ state: 'hidden' })
      await startSession(page)
      await click('设置')
      await click('Agent 与模型')
      const settings = page.getByRole('region', { name: '设置', exact: true })
      const save = async () => {
        await finishSettings(page)
        await settings.waitFor({ state: 'hidden' })
      }
      await click('模型目录')
      const modelSwitches = settings.getByRole('switch', { name: /^Codex / })
      await modelSwitches.first().waitFor()
      const total = await modelSwitches.count()
      for (let i = total - 1; i > 0; i--) await modelSwitches.nth(i).click()
      await save()
      await page.locator('.model-control .model-caption').waitFor()
      await click('设置')
      await click('Agent 与模型')
      await click('模型目录')
      await modelSwitches.nth(1).click()
      await save()
      await page.getByRole('combobox', { name: '分配模型' }).click()
      assert.equal(await page.locator('.model-control [role=option]').count(), 3)
      await page.keyboard.press('Escape')
      // Import anonymous history copies in the disposable CLI home.
      const snapshot = () =>
        page.evaluate(() =>
          window.wails.Call.ByName('argus.local/desktop/internal/live.Service.Snapshot'),
        )
      const cwd = (await snapshot()).Projects.find((p) => p.Available).Directory
      const source = join(home, 'sessions')
      mkdirSync(source, { recursive: true })
      seedLongConversations(source, cwd)
      const id = 'argus-history-example'
      const records = [{ type: 'session_meta', payload: { id, cwd } }]
      for (const [role, text] of [
        ['user', '核对历史会话'],
        ['assistant', '已按时间顺序整理对话。'],
      ]) {
        const user = role === 'user'
        records.push({
          type: 'response_item',
          payload: {
            type: 'message',
            role,
            content: [{ type: user ? 'input_text' : 'output_text', text }],
          },
        })
        records.push({
          type: 'event_msg',
          payload: {
            type: 'item_completed',
            item: {
              type: user ? 'UserMessage' : 'AgentMessage',
              content: [{ type: user ? 'text' : 'Text', text }],
            },
          },
        })
      }
      writeFileSync(
        join(source, 'rollout-argus-example.jsonl'),
        records.map((r) => JSON.stringify(r)).join('\n'),
      )
      await click('设置')
      await click('Agent 与模型')
      await click('Codex 详情')
      const indexHistory = settings.getByRole('switch', { name: '在本机建立会话索引' })
      await indexHistory.waitFor()
      if ((await indexHistory.getAttribute('aria-checked')) !== 'true') await indexHistory.click()
      await settings.getByRole('button', { name: '全部已添加项目', exact: true }).click()
      await click('保存并导入')
      const notice = settings.getByText(/已导入 \d+ 个本地会话/)
      await notice.waitFor()
      await notice.scrollIntoViewIfNeeded()
      const imported = (await snapshot()).Sessions.filter((s) => s.Thread === id)
      assert.equal(imported.length, 1)
      assert(imported[0].Imported)
      assert.deepEqual(
        imported[0].Messages.map((m) => m.Text),
        ['核对历史会话', '已按时间顺序整理对话。'],
      )
      await capture('codex-imported')
      await save()
      await checkLongConversations(page, profile, (await snapshot()).Sessions)
    })
    await run(async (page, click, capture) => {
      if (await page.locator('[data-source=live]').count()) await click('切换到 Mock')
      await reviewMock(page, click, capture)
    })
    assert.ok(calls >= 18)
    assert.ok(mcpCalls > 0)
    assert.equal(readFileSync(configPath, 'utf8'), config)
    console.log('Windows native MCP registration contacted. Original config.toml preserved.')
  } finally {
    release()
    finishDiscussion()
    server.close()
    server.closeAllConnections()
  }
}
