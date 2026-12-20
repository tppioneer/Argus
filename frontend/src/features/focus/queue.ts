/** Focus is an offline demonstration. These transitions never invoke an agent. */
export const labels = {
  route: '待选项目',
  plan: '待确认方案',
  running: '只读分析',
  queued: '暂缓派发',
  done: '已完成',
  approved: '修改中',
  adjust: '调整方案',
  declined: '已拒绝',
}
export type Phase = keyof typeof labels
export type Decision = 'route' | 'plan'
export type Panel = Decision | '' | 'finish'
export type Home = boolean | 'mr'
export type Task = {
  n: number
  title: string
  phase: Phase
  project: string
  icon: string
  kind?: 'analysis'
}
export type Resume = { note: string; info: string }
export type ReviewMemory = {
  pos: number
  file: number
  anchor: number
  sel: [number, number]
  draft: string
}

export const busy = (t: Task) => ['running', 'adjust', 'approved'].includes(t.phase)
export const complete = (t: Task) => ['done', 'declined'].includes(t.phase)

/** Several tickets can share a single read-only project decision. */
export function decisionsFor(tasks: Task[]): Decision[] {
  const result: Decision[] = []
  if (tasks.some((t) => t.phase === 'route')) result.push('route')
  if (tasks.some((t) => t.phase === 'plan')) result.push('plan')
  return result
}

export function assignProject(tasks: Task[], ids: number[], project: string): Task[] {
  return tasks.map((t) =>
    t.phase === 'route' && ids.includes(t.n) ? { ...t, phase: 'running', project } : t,
  )
}

/** Throttling must never stop a batch with no active workers. */
export const shouldDispatch = (queued: boolean, hold: boolean, decisions: number, active: number) =>
  queued && (!hold || decisions < 2 || active === 0)

/** A single reminder can break focus if the entire batch stalls. */
export const reminderVisible = (
  decisions: number,
  dismissed: boolean,
  stalled: boolean,
  pause: boolean,
  focus: boolean,
) => decisions > 0 && !dismissed && (stalled || pause || !focus)

export type Resolution = 'approved' | 'declined' | 'adjust'
export function canResolve(
  key: Resolution,
  stale: boolean,
  currentVersion: number,
  reviewed?: number,
) {
  return key !== 'approved' || (!stale && currentVersion === reviewed)
}
