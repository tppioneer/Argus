import { createPortal } from 'react-dom'
import { ArrowRight } from 'lucide-react'
import { agentName, agentFor } from '../client/agents.js'
import { waitingFor, type inspectPool } from '../client/pool.js'
import type { Project, Session } from '../contracts/argus.js'
import { Dialog } from './Controls.js'
import { AgentIcon } from './Agent.js'
import type { Navigation } from './useNavigation.js'
import './allocation.css'

type Props = { nav: Navigation; project: Project; close: () => void } & (
  | { session: Session; estimate?: never }
  | { session?: never; estimate: ReturnType<typeof inspectPool> }
)

export function Allocation({ nav, project, close, session, estimate }: Props) {
  const agent = session?.agentId ?? agentFor(nav.model)
  const occupied = session?.status === 'running'
  const mayEnd = session && occupied && session.phase === 'analysis' && !session.preparingReport
  const task = session
    ? ([...session.messages]
        .reverse()
        .find((m) => m.role === 'user' && !m.guidance && !m.answer && !m.decision)?.text ??
      session.title)
    : nav.text
  const model = session?.modelId ?? estimate?.model
  const stage = session ? (occupied ? '运行中' : '已释放') : '任务预览'
  const note = !session
    ? '仅模拟会话占用，不调用模型或修改项目文件。'
    : mayEnd
      ? '结束本次只读分析后释放名额，保留已收到的内容。' +
        (session.queue?.length ? '后续消息将暂停排队。' : '')
      : occupied
        ? '任务正在执行，请返回会话查看进度。'
        : '当前会话已释放模型占用，消息记录仍可查看。'

  return createPortal(
    <Dialog title={'单个 Agent · ' + stage} close={close} busy={nav.busy}>
      <section className="allocation">
        <AllocationSummary
          project={project.name}
          branch={project.branch}
          task={task}
          agent={agent}
          name={agentName(agent)}
          model={model ?? '等待空闲模型'}
          load={session ? (occupied ? '占用 1 个会话' : '已释放') : model ? '当前空闲' : '需要排队'}
        />{' '}
        {session?.workspace && (
          <div className="allocation-path">
            独立工作区 <code>{session.workspace.path}</code>
          </div>
        )}
        {estimate && (
          <label className="allocation-isolate">
            <input
              type="checkbox"
              checked={nav.isolated}
              disabled={nav.busy}
              onChange={(e) => nav.setIsolated(e.target.checked)}
              aria-label="使用独立工作区"
              aria-describedby="allocation-workspace-note"
            />
            <span>
              使用独立工作区
              <small id="allocation-workspace-note">
                {nav.isolated
                  ? '确认时为本次任务创建独立的模拟分支和目录。'
                  : '当前使用项目目录。并行修改同一项目时建议勾选。'}
              </small>
            </span>
          </label>
        )}
        {estimate && (
          <p>
            {estimate.model
              ? '按当前占用轮流选择空闲模型，确认时重新核对。'
              : waitingFor(estimate.checks) + '。确认后有空位时自动开始。'}
          </p>
        )}
        <small>{note}</small>
        {nav.error && <p role="alert">{nav.error}</p>}
      </section>
      <footer>
        <button disabled={nav.busy} onClick={close}>
          {session ? '返回' : '返回编辑'}
        </button>
        {estimate && (
          <button className="primary" onClick={nav.send} disabled={!nav.canSend}>
            {model ? '模拟分配' : '确认排队'} <ArrowRight size={16} />
          </button>
        )}
        {mayEnd && (
          <button className="primary" disabled={nav.disabled || !nav.online} onClick={nav.endAuto}>
            结束会话
          </button>
        )}
      </footer>
    </Dialog>,
    document.body,
  )
}

export function AllocationSummary({
  project,
  branch,
  task,
  agent,
  name,
  model,
  load,
  mode = '自动轮询',
}: {
  project: string
  branch?: string
  task: string
  agent: string
  name: string
  model: string
  load: string
  mode?: string
}) {
  return (
    <>
      <div className="allocation-project">
        {project}
        {branch && '　/　' + branch}
      </div>
      <div className="allocation-task">{task}</div>
      <div className="allocation-model" role="status">
        <AgentIcon id={agent} size={23} />
        <div>
          <strong>{name}</strong>
          <small>{model}</small>
        </div>
        <b>{mode}</b>
        <span>{load}</span>
      </div>
    </>
  )
}
