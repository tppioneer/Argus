import type { DispatchState } from './dispatch'
import { defaultTaskLimit, type BotProfile } from './botPreferences'
import { schedule as schedulePlan, type Plan } from './sixPlan'
import { running, schedule } from './workerPool'

export type Work = { data: DispatchState; six: Plan }
export function activeTasks({ data, six }: Work, id: string) {
  return (
    data.sessions.filter((s) => s.botId === id && running(s)).length +
    (id === 'default' ? (six.active?.length ?? 0) : 0)
  )
}

export function changeLimit(profiles: BotProfile[], work: Work, id: string, value: number) {
  if (!Number.isInteger(value) || value < 1 || value > 8 || activeTasks(work, id) > 0)
    return profiles
  return profiles.map((p) => (p.id === id ? { ...p, prefs: { ...p.prefs, limit: value } } : p))
}

// The guided batch belongs to 小汐. Reserve its running tasks before admitting
// regular work, then give the guided batch the remaining slots. Neither queue
// can displace active tasks, including those in conversations off screen.
export function balance(data: DispatchState, six: Plan, profiles: BotProfile[]): Work {
  if (data.policy) return { data, six }
  const limits = new Map(profiles.map((p) => [p.id, p.prefs.limit]))
  const limit = limits.get('default') ?? defaultTaskLimit
  limits.set('default', Math.max(0, limit - (six.active?.length ?? 0)))
  const sessions = data.sessions.some((s) => s.phase === 'queued')
    ? schedule(data.sessions, data.sessions, undefined, limits)
    : data.sessions
  const otherRunning = sessions.filter((s) => s.botId === 'default' && running(s)).length
  const plan = schedulePlan({ ...six, limit, otherRunning })
  limits.set('default', Math.max(0, limit - (plan.active?.length ?? 0)))
  return { data: { ...data, sessions, taskLimits: limits }, six: plan }
}
