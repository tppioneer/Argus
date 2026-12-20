import type { RelayBatch, RelayTask, Snapshot } from '../contracts/argus.js'
import { isAutomatic } from './agents.js'
import { relayResult } from './relay.js'

export function paced(state: Snapshot, botId: string) {
  return !state.relay?.unpacedBots?.includes(botId)
}

function describe(state: Snapshot, task: RelayTask) {
  const { session, report, decision, result, status } = relayResult(state, task)
  const p = session?.pending
  const approved = decision?.value === 'approve' && report?.id === session?.reports.at(-1)?.id
  const pending =
    !result &&
    decision?.value !== 'reject' &&
    p &&
    (p.kind === 'proposal'
      ? report?.id === p.reportId &&
        report.version === p.reportVersion &&
        report.baseRevision === p.baseRevision
      : p.kind === 'command'
        ? approved
        : p.turnId === task.analysisTurnId)
      ? p
      : undefined
  const running =
    !result &&
    session?.status === 'running' &&
    (session.phase === 'repair' ? approved : session.turnId === task.analysisTurnId)
  const group =
    !task.projectId || pending
      ? 'waiting'
      : !task.sessionId
        ? 'queued'
        : running
          ? 'running'
          : 'ended'
  function stageLabel() {
    if (!task.projectId) return status
    if (pending?.kind === 'proposal') return '方案 v' + pending.reportVersion + ' 待确认'
    if (pending?.kind === 'command') return '验证待授权'
    if (pending) return '等待回答'
    if (running) return session?.phase === 'repair' ? '已批准，修复中' : '只读分析中'
    if (
      result ||
      decision?.value === 'reject' ||
      session?.status === 'failed' ||
      session?.status === 'stopped'
    )
      return status
    if (task.sessionId) return '查看原会话'
    return state.relay?.paused ? '等待手动继续' : '待派发'
  }
  const label = stageLabel()
  return { task, session, report, result, status, pending, group, label }
}

// Scope pacing to the originating batch. A paused queue always requires manual resumption.
export function batchOverview(state: Snapshot, batch: RelayBatch) {
  const entries = batch.items.map((task) => describe(state, task))
  const active = entries.some((e) => e.group === 'running')
  const slowing =
    !state.relay?.paused &&
    paced(state, batch.botId ?? 'default') &&
    entries.filter((e) => e.pending).length >= 2
  const rows = entries.map((entry, index) => {
    const { task } = entry
    const held =
      active && slowing && entry.group === 'queued' && isAutomatic(task.modelId) && !task.release
    return { ...entry, index, batchId: batch.id, held, label: held ? '暂缓派发' : entry.label }
  })
  return { rows, active, slowing }
}

export function botOverview(state: Snapshot, botId: string) {
  const tasks = (state.relay?.batches ?? [])
    .filter((b) => (b.botId ?? 'default') === botId)
    .flatMap((b) => batchOverview(state, b).rows)
  const recent = tasks
    .flatMap((row) => (row.task.activity ?? []).map((event) => ({ event, row })))
    .sort((a, b) => b.event.seq - a.event.seq || b.row.index - a.row.index)
    .slice(0, 20)
  return {
    tasks,
    recent,
    waiting: tasks.filter((t) => t.pending),
    unassigned: tasks.filter((t) => !t.task.projectId),
    held: tasks.filter((t) => t.held),
  }
}
