import type { RelayTask, Snapshot } from '../contracts/argus.js'
import { reportFor } from './review.js'
import { verificationText } from './results.js'

// Windows “Copy as path” encloses each file in its own pair of quotes.
export function markdownPath(source: string) {
  const value = source.trim()
  const path = /^"([^"]+)"$/.exec(value)?.[1] ?? value
  return /\.md$/i.test(path) ? path : undefined
}
const pathKey = (s: string) => (markdownPath(s) ?? s.trim()).replaceAll('/', '\\').toLowerCase()
export function unlinkedHint(state: Snapshot, source: string) {
  const key = pathKey(source)
  const known = state.sessions.flatMap((s) => s.reports.map((r) => pathKey(r.path)))
  if (known.includes(key)) return '此路径没有唯一可关联的待审方案'
  const name = key.split('\\').at(-1)
  return known.some((path) => path.split('\\').at(-1) === name)
    ? '与已有报告同名，路径不同'
    : '未关联工作台内的报告'
}
export function relaySources(state: Snapshot) {
  return state.sessions.flatMap((s) => {
    const p = s.pending
    if (p?.kind !== 'proposal') return []
    const report = reportFor(s, p)
    const project = s.workspace ?? state.projects.find((v) => v.id === s.projectId)
    if (!report || !project || report.baseRevision !== project.baseRevision) return []
    return [{ report, project, session: s }]
  })
}
export function sourceFor(state: Snapshot, path: string) {
  const matches = relaySources(state).filter((r) => pathKey(r.report.path) === pathKey(path))
  return matches.length === 1 ? matches[0] : undefined
}
export function relayTasks(state: Snapshot) {
  return state.relay?.batches.flatMap((b) => b.items) ?? []
}
export function relayResult(state: Snapshot, task: RelayTask) {
  const session = state.sessions.find(
    (s) => s.id === task.sessionId && s.projectId === task.projectId,
  )
  const report = session?.reports.find(
    (r) =>
      r.id === task.reportId &&
      r.projectId === task.projectId &&
      r.sessionId === session.id &&
      r.threadId === session.threadId,
  )
  const result = session?.outcomes.find(
    (o) =>
      o.reportId === report?.id &&
      o.reportVersion === report.version &&
      o.baseRevision === report.baseRevision,
  )
  const decision =
    report &&
    session?.messages.find(
      (m) => m.decision?.request.kind === 'proposal' && m.decision.request.reportId === report.id,
    )?.decision
  const status = (() => {
    if (!task.projectId) return '待选项目'
    if (!session) return '排队中'
    if (result) {
      if (result.status === 'completed') return verificationText[result.verification.status]
      return result.status === 'failed' ? '修复失败' : '已停止'
    }
    if (decision?.value === 'reject') return '方案已拒绝'
    if (session.status === 'stopped') return '已停止'
    if (session.status === 'failed') return '需重试'
    if (report && session.pending?.kind === 'proposal' && session.pending.reportId === report.id)
      return '待确认'
    if (session.pending?.kind === 'command' && decision?.value === 'approve') return '待授权'
    if (session.status === 'running') return session.phase === 'repair' ? '修复中' : '分析中'
    return session.pending ? '待回答' : '查看原会话'
  })()
  return { session, report, result, status, decision }
}
export function progress(state: Snapshot, botId?: string) {
  const counts = new Map<string, number>()
  const tasks = botId
    ? (state.relay?.batches
        .filter((b) => (b.botId ?? 'default') === botId)
        .flatMap((b) => b.items) ?? [])
    : relayTasks(state)
  for (const item of tasks) {
    const { status } = relayResult(state, item)
    counts.set(status, (counts.get(status) ?? 0) + 1)
  }
  return [...counts].map(([status, n]) => status + ' ' + n + ' 项').join('，') || '还没有分发任务。'
}
