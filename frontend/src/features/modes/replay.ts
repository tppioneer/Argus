import { pickModel, type SkipReason } from './poolScheduler'
type IconKey = 'openai' | 'claude' | 'gemini' | 'deepseek' | 'qwen'
export type Model = {
  id: string
  name: string
  icon: IconKey
  vendor: string
  qps: number
  maxActive: number
  color: string
  trace: number[]
  enabled: boolean
}
export type Occupancy = Model & {
  active: number
  requests: number[]
  cooldownUntil: number
  remaining: number
}
export type AttemptEvent = {
  index: number
  reason: SkipReason | '429' | 'ready'
  rate: number
  active: number
  remaining: number
}
export interface Decision {
  id: string
  priority: number
  title: string
  sessionId: string
  branch: string
  state: 'running' | 'done'
  start: number
  end?: number
  attempts: AttemptEvent[]
  model: number
  worker: number
  seq: number
}
export type Snapshot = { cursor: number; now: number; models: Occupancy[]; decisions: Decision[] }
export const templates: Model[] = (
  [
    {
      id: 'gpt',
      name: 'GPT-5.4',
      icon: 'openai',
      vendor: 'OpenAI',
      qps: 6,
      maxActive: 2,
      color: '#2181ff',
      trace: [1, 1, 2, 2, 1, 2, 3, 2, 3, 4, 2, 2, 3, 2, 2, 4, 5, 3, 3, 4, 3, 5, 4, 3, 4],
    },
    {
      id: 'claude',
      name: 'Claude Sonnet 4.6',
      icon: 'claude',
      vendor: 'Anthropic',
      qps: 3,
      maxActive: 2,
      color: '#f19923',
      trace: [1, 2, 1, 2, 2, 1, 0, 1, 1, 2, 2, 1, 2, 2, 3, 2, 3, 0, 0, 0, 0, 0, 0, 0, 0],
    },
    {
      id: 'gemini',
      name: 'Gemini 3.1 Pro',
      icon: 'gemini',
      vendor: 'Google',
      qps: 5,
      maxActive: 3,
      color: '#12b598',
      trace: [0, 1, 1, 2, 1, 1, 2, 3, 2, 1, 2, 2, 1, 3, 3, 4, 5, 3, 2, 3, 2, 1, 1, 3, 2],
    },
  ] satisfies Omit<Model, 'enabled'>[]
).map((m) => ({ ...m, enabled: true }))
const issues: [string, number][] = [
  ['OAuth 回调后页面空白', 0],
  ['刷新后登录状态丢失', 0],
  ['订单翻页后筛选条件丢失', 1],
  ['搜索框重复发送请求', 1],
  ['移动端弹窗遮挡确认按钮', 1],
  ['导出 CSV 时中文乱码', 1],
  ['上传头像后未及时更新', 2],
  ['深色模式下标签对比度不足', 2],
]
export const stamp = (s: number) =>
  '14:' + String(30 + Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
export const displayTime = (s: number) =>
  s < 60 ? s + ' 秒' : Math.floor(s / 60) + ' 分 ' + String(s % 60).padStart(2, '0') + ' 秒'
export const extras: Model[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek V3.2',
    vendor: 'DeepSeek',
    icon: 'deepseek',
    color: '#5368fa',
    qps: 4,
    maxActive: 2,
    enabled: true,
    trace: [0, 1, 1, 2, 1, 2, 3, 2, 3, 2, 2, 1, 0, 0, 1, 3, 3, 1, 2, 0, 0, 1, 0, 1, 2],
  },
  {
    id: 'qwen',
    name: 'Qwen3 Coder',
    vendor: 'Alibaba',
    icon: 'qwen',
    color: '#8972f4',
    qps: 4,
    maxActive: 2,
    enabled: true,
    trace: [2, 1, 1, 2, 2, 3, 2, 1, 2, 1, 0, 2, 1, 1, 1, 2, 3, 1, 1, 2, 2, 1, 2, 1, 1],
  },
]

function recent(count: number, t: number) {
  return Array.from({ length: count }, (_, i) => t - Math.round((900 * (i + 1)) / count))
}
// 18 / 19 use a fixed trace, not a local clock or the user's real limits.
export function recentRun(): Snapshot {
  const workers: (string | null)[] = Array(4).fill(null)
  const models: Occupancy[] = templates.map((m) => ({
    ...m,
    active: 0,
    requests: [],
    cooldownUntil: 0,
    remaining: 0,
  }))
  const decisions: Decision[] = []
  let cursor = 0
  for (const sec of [0, 2, 5, 8, 11, 14, 17, 20, 120, 136, 138]) {
    const now = sec * 1000
    for (const row of decisions) {
      if (
        row.state === 'running' &&
        ((row.seq === 0 && sec === 120) || (row.seq === 1 && sec === 136))
      ) {
        row.state = 'done'
        row.end = sec
        workers[row.worker] = null
        models[row.model].active--
      }
    }
    for (const m of models) {
      const rates: Record<string, number> =
        sec === 120
          ? { gemini: 5, gpt: 2, claude: 1 }
          : sec === 136
            ? { gemini: 1, gpt: 4, claude: 0 }
            : {}
      const n = sec === 138 ? m.trace.at(-1) : (rates[m.id] ?? (m.active > 0 ? 1 : 0))
      m.requests = recent(m.enabled && now >= m.cooldownUntil ? Math.min(m.qps, n ?? 0) : 0, now)
    }
    const seq = decisions.length,
      worker = workers.indexOf(null)
    if (!issues[seq] || worker < 0) continue
    const [title, priority] = issues[seq]
    const id = 'ORB-' + (241 + seq)
    const pool = models.map((m) => ({ ...m }))
    const first = pickModel(pool, cursor, now)
    const step = ({ index, reason }: Pick<AttemptEvent, 'index' | 'reason'>): AttemptEvent => ({
      index,
      reason,
      rate: pool[index].requests.length,
      active: pool[index].active,
      remaining: Math.ceil((pool[index].cooldownUntil - now) / 1000),
    })
    let decision = first,
      attempts = first.skipped.map(step)
    // A rate limit on the first request, before a worktree has been modified.
    if (sec === 120 && pool[first.index]?.id === 'claude') {
      attempts.push(step({ index: first.index, reason: '429' }))
      models[first.index].cooldownUntil = now + 30000
      models[first.index].requests.push(now)
      pool[first.index].cooldownUntil = now + 30000
      decision = pickModel(pool, first.nextCursor, now)
      attempts.push(
        ...decision.skipped
          .filter((d) => d.index !== first.index && !first.skipped.some((s) => s.index === d.index))
          .map(step),
      )
    }
    if (decision.index === -1) continue
    const index = decision.index
    attempts.push(step({ index, reason: 'ready' }))

    const row: Decision = {
      id,
      title,
      priority,
      seq,
      worker,
      start: sec,
      attempts,
      model: index,
      state: 'running',
      sessionId: 'B01-' + String(seq + 1).padStart(2, '0'),
      branch: 'fix/' + id.toLowerCase(),
    }
    models[index].active++
    models[index].requests.push(now)
    workers[worker] = row.id
    decisions.unshift(row)
    cursor = decision.nextCursor
  }
  return {
    cursor,
    now: 138,
    models: models.map((m) => ({
      ...m,
      remaining: Math.max(0, (m.cooldownUntil - 138000) / 1000),
    })),
    decisions,
  }
}
