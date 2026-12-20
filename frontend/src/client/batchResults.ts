import { agentName } from './agents.js'
import type { batchOverview } from './overview.js'
import type { Snapshot } from '../contracts/argus.js'

type Rows = ReturnType<typeof batchOverview>['rows']

// Match the visible batch. Never infer a completed change from a proposed file.
export function batchMarkdown(state: Snapshot, rows: Rows) {
  return rows
    .map(({ task, session, result, label }) => {
      const project = state.projects.find((p) => p.id === task.projectId)
      const title = (session?.title || task.source).replace(/[\r\n]+/g, ' ')
      const origin = [project?.name ?? (task.projectId || '尚未分发')]
      if (session) origin.push(session.id, agentName(session.agentId))
      const lines = ['## ' + title, origin.join(' · '), label]
      if (result) {
        lines.push(
          '方案 v' +
            result.reportVersion +
            ' · 基线 ' +
            result.baseRevision +
            ' · 修复 ' +
            result.turnId,
          ...result.changes.map((file) => '- ' + file.path),
          result.verification.output,
        )
      }
      return lines.join('\n')
    })
    .join('\n\n')
}
