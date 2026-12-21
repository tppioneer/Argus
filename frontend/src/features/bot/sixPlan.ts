import { defaultTaskLimit } from './botPreferences'
// Offline examples only. Tickets retain their individual acceptance criteria after grouping.
export const instruction = '帮我处理这 6 张问题单，上传功能需要兼容旧版本。'
export const splitRequest = '#1053 和 #1054 分开处理，其他按你的建议来。'
export const issues = [
  ['搜索条件丢失', '重载列表后仍保留已选筛选条件'],
  ['文件上传失败', '新版和旧版上传接口均可用'],
  ['分页显示异常', '删除末页最后一项后页码正确'],
  ['订单取消逻辑', '取消已支付订单后按约定处理退款'],
  ['重复提交订单', '连续提交不产生第二笔订单'],
  ['返回后搜索被重置', '从详情返回时保留搜索关键词'],
].map(([title, check], i) => ({ id: 1050 + i, title, check }))

export interface Job {
  id: number
  title: string
  tickets: number[]
  reason: string
  file: string
  tests: number
  depends?: number
}
const base: Job[] = [
  {
    id: 1,
    title: '保留列表搜索状态',
    tickets: [1050, 1055],
    reason: '两条复现路径都触发同一次筛选状态重置，合并修复、分别验收。',
    file: 'search/useFilters.ts',
    tests: 8,
  },
  {
    id: 2,
    title: '兼容新旧上传接口',
    tickets: [1051],
    reason: '客户上传受阻。保留旧版响应解析，并覆盖两个版本的回归测试。',
    file: 'upload/adapter.ts',
    tests: 6,
  },
  {
    id: 3,
    title: '修正末页页码',
    tickets: [1052],
    reason: '分页组件可独立修改，与搜索状态无写入冲突。',
    file: 'table/Paginator.tsx',
    tests: 4,
  },
]
const orders: Job[] = [
  {
    id: 4,
    title: '取消已支付订单',
    tickets: [1053],
    reason: '先确定退款路径，再更新订单状态校验。',
    file: 'orders/cancel.ts',
    tests: 5,
  },
  {
    id: 5,
    title: '防止重复提交',
    tickets: [1054],
    reason: '依赖任务 04 的状态校验。验证通过后，在独立分支继续。',
    file: 'orders/submit.ts',
    tests: 7,
    depends: 4,
  },
]
export function jobs(split: boolean): Job[] {
  return [
    ...base,
    ...(split
      ? orders
      : [
          {
            id: 4,
            title: '统一订单状态校验',
            tickets: [1053, 1054],
            reason: '共用订单状态校验。建议一起修改，退款与重复提交规则分别确认。',
            file: 'orders/cancel.ts · orders/submit.ts',
            tests: 12,
          },
        ]),
  ]
}
export interface Plan {
  stage: 'input' | 'analysis' | 'plan' | 'run'
  prompt: string
  manual: boolean
  split: boolean
  revision: number
  adjustment: string
  answers: Record<string, string>
  finished: number[]
  scope: number
  added: number[]
  limit: number
  otherRunning: number
  queued: number[]
  paused: number[]
  interruptions: Record<number, { reason: string; retried: boolean }[]>
  active?: number[]
  started: number[]
  log: { request: string; reply: string }[]
  notice?: string
  git: Record<number, number>
  selected?: number[]
}
export function initialPlan(prompt = instruction): Plan {
  return {
    stage: 'input',
    prompt,
    manual: false,
    split: false,
    revision: 1,
    adjustment: '',
    answers: {},
    finished: [],
    scope: 1,
    added: [],
    paused: [],
    interruptions: {},
    limit: defaultTaskLimit,
    otherRunning: 0,
    queued: [],
    started: [],
    log: [],
    git: {},
  }
}
export function revise(plan: Plan, text: string): Plan {
  if (plan.stage !== 'plan') return plan
  const separate = /拆开|分开|拆分|分别处理|拆成|独立处理/.test(text)
  const together = /合并|一起处理|合在一起|恢复原/.test(text)
  const refs: string[] = text.match(/10\d{2}/g) ?? []
  if (
    separate === together ||
    /不要|不再|别拆|不用/.test(text) ||
    refs.some((id) => !['1053', '1054'].includes(id)) ||
    !(/订单|恢复原/.test(text) || (refs.includes('1053') && refs.includes('1054')))
  )
    return plan
  if (plan.split === separate) return plan
  return { ...plan, split: separate, revision: plan.revision + 1, adjustment: text }
}
export interface Decision {
  key: string
  job: number
  ref: string
  title: string
  reason: string
  choices: string[]
  impacts: string[]
}
export function questions(p: Plan): Decision[] {
  if (p.stage !== 'run') return []
  const rules: Decision[] = [
    {
      key: 'refund',
      job: 4,
      ref: '#1053',
      title: '取消已支付订单后，如何处理退款？',
      reason: '现有流程只取消未支付订单。新增退款行为会改变资金流转，需要你决定。',
      choices: ['进入人工退款审核', '原路自动退款'],
      impacts: ['先生成待审核记录，通过后再退款。', '取消成功后直接发起退款，无需二次确认。'],
    },
    {
      key: 'repeat',
      job: p.split ? 5 : 4,
      ref: '#1054',
      title: '用户重复提交订单时，如何回应？',
      reason: '两种方式都能避免重复下单，区别在于用户接下来看到的内容。',
      choices: ['返回已有订单', '提示重复提交'],
      impacts: ['直接打开首次创建的订单，不创建新记录。', '停留在当前页，提示用户去订单列表查看。'],
    },
  ]
  return [
    ...rules,
    ...(p.manual
      ? batch(p).map((j) => ({
          key: 'approve' + j.id,
          job: j.id,
          ref: refs(j),
          title: '允许修改「' + j.title + '」吗？',
          reason: j.reason,
          choices: ['批准本项修改'],
          impacts: ['仅限 ' + j.file + ' 及相应测试。'],
        }))
      : []),
  ]
}
export function remaining(p: Plan) {
  return questions(p).filter((d) => !p.answers[d.key])
}
export function decide(p: Plan, key: string, answer: string): Plan {
  const d = remaining(p).find((q) => q.key === key)
  return d?.choices.includes(answer)
    ? schedule({ ...p, answers: { ...p.answers, [key]: answer } })
    : p
}
export const two = (n: number) => String(n).padStart(2, '0')
export const refs = (job: Job) => job.tickets.map((t) => '#' + t).join('  ')
export const branch = (job: Job) => 'fix/orbit-' + job.tickets[0]
export const directory = (job: Job) => 'D:\\Argus\\worktrees\\orbit-web\\' + branch(job).slice(4)
export const mr = (job: Job) => '!' + (200 + job.id)

export const scopes = ['仅分析', '修改与测试', '自动提交', '自动推送', '自动创建 MR']
export const extraIssues = [
  { id: 1056, title: '旧版文件上传失败', check: '旧版客户端上传后能读取文件地址' },
  { id: 1057, title: '导出中文乱码', check: '中文列名与内容在 Excel 中显示正常' },
]
export function batch(p: Plan): Job[] {
  const all = jobs(p.split)
  if (p.added.includes(1056)) {
    all[1] = {
      ...all[1],
      tickets: [1051, 1056],
      reason: '原单明确引用 #1051，旧版上传已在本次兼容范围内。复用原分支并分别验收。',
    }
  }
  if (p.added.includes(1057))
    all.push({
      id: 6,
      title: '修复导出中文乱码',
      file: 'export/csv.ts',
      tickets: [1057],
      tests: 3,
      reason: '导出编码与当前改动无关，独立验证中文表头和数据。',
    })
  return all
}
export function delivery(p: Plan) {
  const all = batch(p)
  return [...issues, ...extraIssues.filter((i) => p.added.includes(i.id))].map((i) => ({
    ...i,
    job: all.find((j) => j.tickets.includes(i.id))!,
    decision: p.answers[i.id === 1053 ? 'refund' : i.id === 1054 ? 'repeat' : ''],
  }))
}
function waiting(p: Plan, j: Job) {
  if (p.stage !== 'run' || !p.scope) return '未派发'
  if (p.finished.includes(j.id)) return '已验证'
  if (stopped(p, j.id)) return '已终止'
  if (p.paused.includes(j.id)) return '已暂停'
  const q = remaining(p).find((d) => d.job === j.id)
  if (q) return q.key.startsWith('approve') ? '待批准' : '待决策'
  if (j.depends && !p.finished.includes(j.depends)) return '等待 04'
  return ''
}
// Running jobs keep their slots. Only ready jobs enter the queue, in arrival order.
function allocate(p: Plan) {
  const concurrency = Math.max(0, p.limit - p.otherRunning)
  const eligible = batch(p)
    .filter((j) => !waiting(p, j))
    .map((j) => j.id)
  const ordered = [...new Set([...(p.active ?? []), ...p.queued, ...eligible])].filter((id) =>
    eligible.includes(id),
  )
  return { active: ordered.slice(0, concurrency), queued: ordered.slice(concurrency) }
}
export function schedule(p: Plan): Plan {
  const { active, queued } = allocate(p)
  return { ...p, active, queued, started: [...new Set([...p.started, ...active])] }
}
export function status(p: Plan, j: Job) {
  return waiting(p, j) || ((p.active ?? allocate(p).active).includes(j.id) ? '执行中' : '排队中')
}
export function hasTree(p: Plan, j: Job) {
  return p.started.includes(j.id) || ['执行中', '已验证'].includes(status(p, j))
}
function stopped(p: Plan, id: number) {
  return p.interruptions[id]?.at(-1)?.retried === false
}

export function terminate(p: Plan, id: number, reason: string): Plan {
  const job = batch(p).find((j) => j.id === id)
  if (!job || status(p, job) !== '执行中') return p
  const reply =
    refs(job) +
    ' 提前终止，已保留工作区 W-' +
    two(id) +
    ' 和已有修改。点击「重试」或发送「重试 #' +
    job.tickets[0] +
    '」。'
  return schedule({
    ...p,
    interruptions: {
      ...p.interruptions,
      [id]: [...(p.interruptions[id] ?? []), { reason, retried: false }],
    },
    notice: undefined,
    log: [...p.log, { request: '', reply }],
  })
}

// Direct entry to the same interrupted six-ticket batch as the walkthrough.
export function interruptedDemo(): Plan {
  const plan = revise({ ...initialPlan(), stage: 'plan' }, splitRequest)
  return terminate(schedule({ ...plan, stage: 'run' }), 3, '执行连接中断')
}

export function retryTask(p: Plan, id: number, request = ''): Plan {
  const job = batch(p).find((j) => j.id === id)
  if (!job || !stopped(p, id)) return p
  const history = p.interruptions[id]
  const next = schedule({
    ...p,
    interruptions: {
      ...p.interruptions,
      [id]: [...history.slice(0, -1), { ...history[history.length - 1], retried: true }],
    },
    queued: [...p.queued, id],
    notice: undefined,
  })
  const result = next.active?.includes(id)
    ? '已开始第 ' + (history.length + 1) + ' 次执行。'
    : '并发名额已满，已排队等待空位。'
  const reply =
    '仅重试任务 ' +
    two(id) +
    '（' +
    refs(job) +
    '）。' +
    result +
    '沿用原上下文、工作区 W-' +
    two(id) +
    ' 和已有修改。'
  return { ...next, log: [...p.log, { request, reply }] }
}

export function gitState(p: Plan, j: Job) {
  return p.git[j.id] ?? 1
}
export function receipt(p: Plan, j: Job) {
  return ['', '待提交', '已提交', '已推送', 'MR ' + mr(j) + ' 待检视'][gitState(p, j)]
}
export function publish(p: Plan, ids: number[], level: number): Plan {
  if (![2, 3, 4].includes(level) || !ids.length || ids.some((id) => !p.finished.includes(id)))
    return p
  const git = { ...p.git }
  for (const id of ids) git[id] = Math.max(level, git[id] ?? 1)
  return {
    ...p,
    git,
    selected: undefined,
    notice:
      ids.length +
      ' 条分支已' +
      ['', '', '提交到本地', '推送至远程', '创建 MR，等待人工检视'][level] +
      '。',
  }
}
export function advance(p: Plan): Plan {
  const { active, queued } = allocate(p)
  if (!active.length) return p
  // Show a single completion when there is a queue so the refill is visible.
  const finished = queued.length ? active.slice(0, 1) : active
  const next = schedule({ ...p, finished: [...p.finished, ...finished] })
  const started = batch(next).filter((j) => next.active?.includes(j.id) && !active.includes(j.id))
  next.notice =
    next.finished.length === batch(next).length
      ? '所有任务已通过验证。可以分批交付，也可以选择全部分支。'
      : finished.length +
        ' 项通过验证。' +
        (started.length ? started.map(refs).join('、') + ' 已自动开始执行。' : '')
  return p.scope > 1 ? publish(next, finished, p.scope) : next
}
export function progress(p: Plan) {
  const counts = new Map<string, number>()
  for (const j of batch(p)) {
    const state = status(p, j)
    counts.set(state, (counts.get(state) || 0) + 1)
  }
  return [...counts].map(([k, n]) => n + ' 项' + k).join('，')
}
export function message(p: Plan, text: string): Plan {
  const request = text.trim()
  if (!request || p.stage !== 'run') return p
  function respond(reply: string, next = p): Plan {
    return { ...next, notice: undefined, log: [...p.log, { request, reply }] }
  }
  if (/Nova|Atlas|跨项目|其他项目/i.test(request))
    return respond('这里只跟进 Orbit Web。其他项目请切换 Bot。')
  const ids = [...new Set(Array.from(request.matchAll(/#?\b(\d{4})\b/g), (m) => Number(m[1])))]
  const all = batch(p)
  const task = all.find((j) => j.tickets.includes(ids[0]))
  const add = ids.filter((id) => extraIssues.some((i) => i.id === id) && !p.added.includes(id))
  if (/提交代码|提交并|推送|创建\s*MR|合并分支/i.test(request))
    return respond('请在验证后的交付清单选择分支并确认 Git 操作。聊天消息不会直接修改仓库。')
  if (/重试|重跑|重新执行/.test(request)) {
    if (
      !task ||
      ids.length !== 1 ||
      !/^(?:小汐[，, ]*)?(?:请|麻烦)?(?:帮我)?(?:只|再)?(?:重试|重跑|重新执行)(?:一下|一次)?\s*(?:任务|问题单)?\s*#?\d{4}[。！! ]*$/.test(
        request,
      )
    )
      return respond('请明确指定一张单，例如「重试 #1052」。本次未重试。')
    if (!stopped(p, task.id))
      return respond(
        '任务 ' + two(task.id) + ' 当前' + status(p, task) + '，只有提前终止的任务可以重试。',
      )
    return retryTask(p, task.id, request)
  }
  if (
    add.length &&
    !/不要|取消|不再|先不|不用/.test(request) &&
    (/追加|再.{0,8}处理|加上|新增|处理|加入|加进|安排|接着做/.test(request) ||
      /^([#\d\s、,，和]+)$/.test(request))
  ) {
    const next = schedule({ ...p, added: [...p.added, ...add], selected: undefined })
    const replies = []
    if (add.includes(1056)) replies.push('#1056 引用了 #1051，复用上传任务 02 和旧版验收。')
    if (add.includes(1057)) {
      const extra = batch(next).find((j) => j.id === 6)!
      replies.push(
        '#1057 独立建项，' +
          (status(next, extra) === '排队中'
            ? next.limit + ' 个名额已满，有空位时自动开始。'
            : status(next, extra) + '。'),
      )
    }
    if (ids.some((id) => !delivery(next).some((i) => i.id === id)))
      replies.push('其余编号不在示例中，未派发。')
    return respond(replies.join(''), next)
  }
  if (task && /暂停|恢复|继续执行/.test(request)) {
    if (stopped(p, task.id))
      return respond('任务已提前终止。如需继续，请发送「重试 #' + ids[0] + '」。')
    if (p.finished.includes(task.id)) return respond('该任务已经验证完成。')
    if (ids.length !== 1 || /不要|取消|不用/.test(request))
      return respond('请指定一张单和一项操作，例如「暂停 #1052」。')
    if (/暂停/.test(request))
      return respond(
        '已暂停任务 ' + two(task.id) + '，保留已有工作区。',
        schedule({ ...p, paused: [...new Set([...p.paused, task.id])] }),
      )
    return respond(
      '已恢复调度，满足授权与依赖条件后自动使用空闲名额。',
      schedule({ ...p, paused: p.paused.filter((id) => id !== task.id) }),
    )
  }
  if (task) {
    return respond(
      '任务 ' +
        two(task.id) +
        ' · ' +
        refs(task) +
        ' · ' +
        status(p, task) +
        (p.finished.includes(task.id) ? ' · ' + receipt(p, task) : '') +
        '。' +
        task.reason,
    )
  }
  if (/进度|状态|哪些|结果|汇总|怎么样|多少/.test(request) && !ids.length)
    return respond(delivery(p).length + ' 张单，' + all.length + ' 个任务。' + progress(p) + '。')
  return respond(
    '本次演练支持追加 #1056、#1057，查询进度，以及按单号暂停、恢复任务或重试已终止的任务。',
  )
}
