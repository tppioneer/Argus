import { pickModel, type SkipReason } from './poolScheduler'
type IconKey = 'openai' | 'claude' | 'gemini' | 'deepseek' | 'qwen'
export type Model = {
  id: string
  name: string
  icon: IconKey
  vendor: string
  color: string
  enabled: boolean
}
export type Occupancy = Model & {
  active: number
}
export type AttemptEvent = {
  index: number
  reason: SkipReason | 'ready'
  active: number
}
export interface Decision {
  id: string
  priority: number
  title: string
  sessionId: string
  branch: string
  state: 'running' | 'done' | 'failed'
  response?: string
  start: number
  end?: number
  attempts: AttemptEvent[]
  model: number
  worker: number
  seq: number
}
export type Snapshot = { cursor: number; models: Occupancy[]; decisions: Decision[] }
export const templates: Model[] = (
  [
    {
      id: 'gpt',
      name: 'GPT-5.4',
      icon: 'openai',
      vendor: 'OpenAI',
      color: '#2181ff',
    },
    {
      id: 'claude',
      name: 'Claude Sonnet 4.6',
      icon: 'claude',
      vendor: 'Anthropic',
      color: '#f19923',
    },
    {
      id: 'gemini',
      name: 'Gemini 3.1 Pro',
      icon: 'gemini',
      vendor: 'Google',
      color: '#12b598',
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
    enabled: true,
  },
  {
    id: 'qwen',
    name: 'Qwen3 Coder',
    vendor: 'Alibaba',
    icon: 'qwen',
    color: '#8972f4',
    enabled: true,
  },
]

// Fixed provider responses for the offline log, independent of the model picker.
const responses: Record<string, string | undefined> = { 'ORB-245': 'HTTP 429 Too Many Requests' }
export function recentRun(): Snapshot {
  const workers: (string | null)[] = Array(4).fill(null)
  const models: Occupancy[] = templates.map((m) => ({
    ...m,
    active: 0,
  }))
  const decisions: Decision[] = []
  let cursor = 0
  for (const sec of [0, 2, 5, 8, 11, 14, 17, 20, 120, 136]) {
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
    const seq = decisions.length,
      worker = workers.indexOf(null)
    if (!issues[seq] || worker < 0) continue
    const [title, priority] = issues[seq]
    const id = 'ORB-' + (241 + seq)
    const decision = pickModel(models, cursor)
    if (decision.index === -1) continue
    const index = decision.index
    const attempts: AttemptEvent[] = decision.skipped.map((skip) => ({
      ...skip,
      active: models[skip.index].active,
    }))
    attempts.push({ index, reason: 'ready', active: models[index].active })
    const response = responses[id]
    const row: Decision = {
      id,
      title,
      priority,
      seq,
      worker,
      start: sec,
      attempts,
      model: index,
      ...(response
        ? { state: 'failed' as const, response, end: sec }
        : { state: 'running' as const }),
      sessionId: 'B01-' + String(seq + 1).padStart(2, '0'),
      branch: 'fix/' + id.toLowerCase(),
    }
    if (row.state === 'running') {
      models[index].active++
      workers[worker] = row.id
    }
    decisions.unshift(row)
    cursor = decision.nextCursor
  }
  return { cursor, models, decisions }
}
