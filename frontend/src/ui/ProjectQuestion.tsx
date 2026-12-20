import { Clock3, MessageSquareText } from 'lucide-react'
import { currentBot } from '../client/bots.js'
import { modelName } from '../client/pool.js'
import { agentFor, agentName } from '../client/agents.js'
import type { batchOverview } from '../client/overview.js'
import type { Navigation } from './useNavigation.js'
import { ProjectIcon } from './Workspace.js'

type Row = ReturnType<typeof batchOverview>['rows'][number]

export function ProjectQuestion({ row, nav }: { row: Row; nav: Navigation }) {
  const { state } = nav
  const { task, batchId, index } = row
  return (
    <section className="project-question" aria-label={task.source}>
      <div className="relay-row">
        <MessageSquareText size={20} />
        <div>
          <strong title={task.source}>{task.source}</strong>
          <small>
            {agentName(agentFor(task.modelId))} · {modelName(task.modelId)}
          </small>
        </div>
        <span className="attention">
          <Clock3 size={14} />
          待选项目
        </span>
      </div>
      <div className="question-projects">
        <small>
          {state.relay?.paused
            ? '选择所属项目后，返回对话继续分发。'
            : '选择所属项目，加入只读分析队列。'}
        </small>
        {state.projects.map((project) => (
          <button
            key={project.id}
            title={project.path}
            disabled={nav.disabled || !nav.online || !nav.connected}
            onClick={() =>
              nav.botAction({
                type: 'relayProject',
                botId: currentBot(state).id,
                batchId,
                index,
                projectId: project.id,
              })
            }
          >
            <ProjectIcon id={project.id} />
            <span>{project.name}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
