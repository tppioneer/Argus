// Offline examples only. Tickets retain their individual acceptance criteria after grouping.
export const instruction =
  '帮我处理这 6 张问题单，优先解决影响客户使用的，上传相关的问题注意兼容旧版本。'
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
      ? jobs(p.split).map((j) => ({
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
  return d?.choices.includes(answer) ? { ...p, answers: { ...p.answers, [key]: answer } } : p
}
export const two = (n: number) => String(n).padStart(2, '0')
export const refs = (job: Job) => job.tickets.map((t) => '#' + t).join('  ')
export const branch = (job: Job) => 'fix/orbit-' + job.tickets[0]
export const directory = (job: Job) => 'D:\\Argus\\worktrees\\orbit-web\\' + branch(job).slice(4)
export const mr = (job: Job) => '!' + (200 + job.id)
export function status(p: Plan, j: Job) {
  if (p.stage !== 'run') return '未派发'
  if (p.finished.includes(j.id)) return '已验证'
  const pending = remaining(p).find((q) => q.job === j.id)
  if (pending) return pending.key.startsWith('approve') ? '待批准' : '待决策'
  if (j.depends && !p.finished.includes(j.depends)) return '等待 04'
  return '执行中'
}
export function advance(p: Plan): Plan {
  const ready = jobs(p.split).filter((j) => status(p, j) === '执行中')
  return ready.length ? { ...p, finished: [...p.finished, ...ready.map((j) => j.id)] } : p
}
export function delivery(p: Plan) {
  return issues.map((i) => ({
    ...i,
    job: jobs(p.split).find((j) => j.tickets.includes(i.id))!,
    decision: p.answers[i.id === 1053 ? 'refund' : i.id === 1054 ? 'repeat' : ''],
  }))
}
export function exportText(p: Plan) {
  if (p.finished.length !== jobs(p.split).length) return ''
  return [
    '# Orbit Web · 六单交付（模拟）',
    p.prompt,
    ...delivery(p).map(
      (i) =>
        '## #' +
        i.id +
        ' ' +
        i.title +
        ' · 任务 ' +
        two(i.job.id) +
        ' · MR ' +
        mr(i.job) +
        '\n' +
        [i.decision, i.check + ' · 验证通过', branch(i.job), i.job.file].filter(Boolean).join('\n'),
    ),
  ].join('\n\n')
}
