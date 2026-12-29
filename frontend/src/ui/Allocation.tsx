import { useId } from 'react'
import { GitBranch } from 'lucide-react'
import { createPortal } from 'react-dom'
import { agentName } from '../client/agents.js'
import type { Project, Session } from '../contracts/argus.js'
import { Dialog } from './Controls.js'
import { AgentIcon } from './Agent.js'
import type { Navigation } from './useNavigation.js'
import './allocation.css'

export function IsolationChoice({
  checked,
  disabled,
  change,
  simulation = false,
  reason,
}: {
  checked: boolean
  disabled: boolean
  change: (on: boolean) => void
  simulation?: boolean
  reason?: string
}) {
  const hintId = useId()
  const hint =
    reason || (simulation ? '发送时创建模拟分支和目录。' : '首发前从当前提交创建独立工作树，不包含未提交改动。')
  const locked = disabled || (!!reason && !checked)
  return (
    <label
      className="allocation-isolate"
      title={hint}
      tabIndex={locked ? 0 : undefined}
      aria-describedby={hintId}
    >
      <input
        type="checkbox"
        aria-label="使用独立工作区"
        aria-describedby={hintId}
        checked={checked}
        disabled={locked}
        onChange={(e) => change(e.target.checked)}
      />
      <GitBranch size={15} aria-hidden="true" />
      worktree
      <small id={hintId} role="tooltip">
        {hint}
      </small>
    </label>
  )
}

type Props = { nav: Navigation; project: Project; close: () => void; session: Session }

export function Allocation({ nav, project, close, session }: Props) {
  const agent = session.agentId
  const occupied = session.status === 'running'
  const mayEnd = occupied && session.phase === 'analysis' && !session.preparingReport
  const task =
    [...session.messages]
      .reverse()
      .find((m) => m.role === 'user' && !m.guidance && !m.answer && !m.decision)?.text ??
    session.title
  const model = session.modelId
  const stage = occupied ? '运行中' : '已释放'
  const note = mayEnd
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
          load={occupied ? '占用 1 个会话' : '已释放'}
        />{' '}
        {session?.workspace && (
          <div className="allocation-path">
            独立工作区 <code>{session.workspace.path}</code>
          </div>
        )}
        <small>{note}</small>
        {nav.error && <p role="alert">{nav.error}</p>}
      </section>
      <footer>
        <button disabled={nav.busy} onClick={close}>
          返回
        </button>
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
