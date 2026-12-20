import type { Session, Snapshot } from '../contracts/argus.js'

export function archiveReason(s: Session) {
  if (s.pending) return '等待决定'
  if (s.status === 'running') return '正在运行'
  if (s.queue?.length || s.assignment) return '仍有排队任务'
  return ''
}
export function cleanupReason(s: Session, state: Snapshot) {
  if (archiveReason(s)) return archiveReason(s)
  if (
    !s.workspace ||
    s.workspace.id !== s.projectId ||
    (!s.workspace.path.startsWith('C:\\ArgusMock\\worktrees\\' + s.id + '\\') &&
      s.workspace.path !== 'C:\\ArgusMock\\worktrees\\' + s.id)
  )
    return '共享目录'
  if (
    state.sessions.some((other) => other.id !== s.id && other.workspace?.path === s.workspace?.path)
  )
    return '共享目录'
  if (s.changes.length || s.outcomes.some((o) => o.changes.length)) return '保留未合并改动'
  return ''
}
