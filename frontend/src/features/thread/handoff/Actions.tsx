import { useState, useRef } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  CircleCheck,
  CirclePause,
  GitBranch,
  FolderGit2,
  Settings2,
  FlaskConical,
  Info,
} from 'lucide-react'
import { BIcon } from '../../../components/shell/kit'
import { Dialog } from '../../../components/ui'
import { PublishDialog } from './PublishDialog'
import { RadialMenu, type ActionKind } from './RadialMenu'
import { catalogById, demoProfile, readProfile } from '../../settings/agentProfile'
import { openAgentSettings } from '../../settings/center'
import { guardrailsEnabled } from '../../guardrails/config'
import { candidates } from './routes'
import type { Model, Project, Session } from '../store'
import { files } from '../changeData'
import { compatibleSession, next, task, transferRequest, transferScope } from './state'
import { readPublishSettings, writePublishSettings, type PublishSettings } from './publish'
import './actions.css'

export type Actions = {
  s: Session
  sessions: Session[]
  busy: Record<string, boolean>
  switchTo: (agent: string, target?: string, note?: string) => void
  visit: (id: string) => void
  toast: (message: string) => void
  publish: (settings: PublishSettings) => boolean
  configOpen: boolean
  configure: (open: boolean) => void
}
type Props = Actions & { project: Project; models: Model[] }
export function agentName(id: string) {
  return id === 'gemini' ? 'Gemini CLI' : (catalogById[id]?.name ?? id)
}
export function AgentLogo({ id, size = 20 }: { id: string; size?: number }) {
  if (id === 'gemini') return <BIcon provider="Google" size={size} />
  const agent = catalogById[id]
  return agent ? (
    <img
      alt=""
      width={size}
      height={size}
      className={id === 'codex' || id === 'zcode' ? 'openai' : ''}
      src={agent.icon}
    />
  ) : null
}

export function optionsForCurrent(s: Session, project: Project, models: Model[]) {
  const scope = guardrailsEnabled ? transferScope(s, project) : undefined
  const selected = models.filter((m) => m.id === s.modelId)
  return candidates(
    readProfile() ?? demoProfile(),
    selected,
    s.handoff?.exhausted ?? [],
    scope,
  ).find((c) => c.id === s.handoff?.agent)
}
export function options(s: Session, project: Project, models: Model[], dest?: Session) {
  const scope = guardrailsEnabled ? transferScope(s, project, dest) : undefined
  return candidates(readProfile() ?? demoProfile(), models, s.handoff?.exhausted ?? [], scope)
    .filter((c) => c.id !== s.handoff?.agent && (!dest || dest.handoff?.agent === c.id))
    .sort((a, b) => Number(!!a.reason) - Number(!!b.reason))
}

function Workspace({ s, project }: Pick<Props, 's' | 'project'>) {
  return (
    <div className="qa-workspace">
      <FolderGit2 /> {project.name}
      <span />
      <GitBranch /> {s.handoff!.branch}
    </div>
  )
}

function SwitchDialog({
  s,
  project,
  models,
  sessions,
  busy,
  switchTo,
  locked,
  dismiss,
}: Props & {
  locked: string
  dismiss: () => void
}) {
  const [existing, setExisting] = useState(false)
  const [picked, pick] = useState<string>()
  const [note, writeNote] = useState('')
  const request = transferRequest(s)
  const review = s.handoff?.review
  const goal = review?.task ?? task
  const list = existing
    ? sessions
        .filter((x) => compatibleSession(s, x, project) && !busy[x.id])
        .flatMap((x) =>
          options(s, project, models, x)
            .filter((r) => r.model.id === x.modelId)
            .map((r) => ({ ...r, key: x.id, target: x })),
        )
    : options(s, project, models).map((r) => ({ ...r, key: r.id, target: undefined }))
  const selected =
    picked === undefined ? list.find((r) => !r.reason) : list.find((r) => r.key === picked)
  const confirm = () => {
    if (!selected || selected.reason || locked) return
    dismiss()
    switchTo(selected.id, selected.target?.id, note.trim())
  }
  return (
    <Dialog
      title="切换 Agent"
      open
      confirmLabel="切换并继续"
      disabled={!selected || !!selected.reason || !!locked}
      onConfirm={confirm}
      onCancel={dismiss}
    >
      <Workspace s={s} project={project} />
      <div className="qa-segments" role="group" aria-label="接手方式">
        {[false, true].map((isExisting) => (
          <button
            type="button"
            key={String(isExisting)}
            aria-pressed={existing === isExisting}
            onClick={() => {
              if (existing !== isExisting) {
                setExisting(isExisting)
                pick(undefined)
              }
            }}
          >
            {isExisting ? '已有会话' : '新会话'}
          </button>
        ))}
      </div>
      <div className="qa-options" aria-label={existing ? '当前工作区的空闲会话' : '可接手的 Agent'}>
        {list.map(({ id, key, model, reason, target }) => {
          const active = !reason && !locked && selected?.key === key
          return (
            <button
              key={key}
              type="button"
              className="qa-choice"
              aria-label={'交给 ' + (target?.title ?? agentName(id)) + ' 继续'}
              aria-pressed={active}
              disabled={!!reason || !!locked}
              onClick={() => pick(key)}
            >
              <AgentLogo id={id} size={24} />
              <span>
                <strong>{target?.title ?? agentName(id)}</strong>
                <small>
                  {target ? agentName(id) + ' · ' : ''}
                  {model.name}
                </small>
              </span>
              {reason ? <small>{reason}</small> : <i>{active && <Check />}</i>}
            </button>
          )
        })}
        {!list.length && <p>{existing ? '当前工作区没有可接手的空闲会话' : '未接入其他 Agent'}</p>}
        {locked ? (
          <p>{locked}</p>
        ) : (
          !existing &&
          list.every((r) => r.reason) && (
            <button
              type="button"
              className="qa-setup"
              onClick={() => {
                dismiss()
                openAgentSettings()
              }}
            >
              <Settings2 />
              管理接入
            </button>
          )
        )}
      </div>
      <div className="qa-label">
        交接内容{review && ` · ${agentName(s.handoff!.agent)}`}{' '}
        <small>{s.committed ? '沿用本地提交' : `沿用 ${files.length} 个未提交文件`}</small>
      </div>
      <div className="qa-summary">
        <strong>{goal}</strong>
        {review && <p>已确认 · 同邮箱账号 · {review.rule}</p>}
        {request !== goal && <p>补充要求 · {request}</p>}
        <div>
          <CircleCheck />
          {review?.progress ?? 'GitHub 登录已接入，类型检查通过'}
        </div>
        <div>
          <FlaskConical />
          待完成 · {review?.next ?? next}
        </div>
      </div>
      <label className="qa-label" htmlFor="qa-note">
        交接备注 <small>选填</small>
      </label>
      <textarea
        id="qa-note"
        aria-label="交接备注"
        className="qa-input"
        rows={2}
        value={note}
        onChange={(e) => writeNote(e.target.value)}
        placeholder="补充下一步的要求，例如先验证回调超时…"
      />
      <p className="qa-hint">
        <Info />
        保留原会话，未发送的草稿不会转交。
      </p>
    </Dialog>
  )
}

export function QuickActions(props: Props) {
  const { s, project, models, busy, visit, publish, toast, configOpen, configure } = props
  const h = s.handoff!
  const [switching, setSwitching] = useState(false)
  const saved = readPublishSettings(project, h.branch)
  const trigger = useRef<HTMLButtonElement>(null)
  const dismiss = () => {
    setSwitching(false)
    configure(false)
    requestAnimationFrame(() => {
      if (!document.querySelector('dialog[open]')) trigger.current?.focus({ preventScroll: true })
    })
  }
  if (h.to)
    return (
      <div className="qa-rail">
        <div className="qa-info">
          <ArrowRightLeft size={17} />
          已交给 {h.to.name} 继续
        </div>
        <button className="qa-return" onClick={() => visit(h.to!.id)}>
          前往接手会话 <ArrowRight size={15} />
        </button>
      </div>
    )
  if (h.stage === 'idle') return null
  const paused = h.stage === 'quota'
  const workspaceChanged =
    project.path !== h.root || project.branch !== h.branch || project.id !== s.pid
  const locked = busy[s.id]
    ? '任务进行中'
    : s.discarded
      ? '变更已撤销'
      : workspaceChanged
        ? '工作区已变更'
        : ''
  const route = optionsForCurrent(s, project, models)
  const blocked = workspaceChanged
    ? '工作区已变化，请返回原分支。'
    : paused
      ? 'Codex 额度已用尽。可先保存配置，切换 Agent 后再发送。'
      : locked ||
        (s.committed
          ? '没有待提交的变更'
          : s.mode === '只读模式'
            ? '当前为只读模式，无法发送提交请求。'
            : !route || route.reason || route.model.id !== s.modelId
              ? '当前 Agent 或模型不可用，请检查接入和仓库权限。'
              : '')
  function choose(kind: ActionKind, edit = false) {
    if (kind === 'switch') return setSwitching(true)
    // Re-check the displayed route before one-click dispatch, including changes in another window.
    const current = readPublishSettings(project, h.branch)
    if (
      edit ||
      blocked ||
      !current ||
      saved?.method !== current.method ||
      saved.target !== current.target ||
      saved.rebase !== current.rebase
    ) {
      configure(true)
      return
    }
    if (!publish(current)) configure(true)
  }
  function save(settings: PublishSettings, send: boolean) {
    if (workspaceChanged) return
    if (send && (blocked || !publish(settings))) return
    const durable = writePublishSettings(project, h.branch, settings)
    dismiss()
    if (!durable) toast('配置仅在当前页面有效')
    else if (!send) toast('已保存提交配置，未发送提示词')
  }
  return (
    <div className="qa-rail">
      {paused ? (
        <div role="status" className="qa-info qa-quota">
          <CirclePause size={19} />
          <div>
            <strong>Codex 套餐额度已用尽</strong>
            <span>预计 16:00 恢复</span>
          </div>
        </div>
      ) : s.committed ? (
        <div className="qa-info">
          <CircleCheck size={17} />
          已提交到本地 · {h.branch}
        </div>
      ) : (
        <div className="qa-info">
          <GitBranch size={15} />
          {h.branch}
          <span>{s.discarded ? '变更已撤销' : `${files.length} 个文件未提交`}</span>
        </div>
      )}
      <RadialMenu
        trigger={trigger}
        empty={!!(s.committed || s.discarded)}
        paused={paused}
        saved={saved}
        blocked={blocked}
        choose={choose}
      />
      {(switching || configOpen) && (
        <div className="qa-panel">
          {switching ? (
            <SwitchDialog {...props} locked={locked} dismiss={dismiss} />
          ) : (
            <PublishDialog
              agent={agentName(h.agent)}
              source={h.branch}
              changeCount={s.discarded || s.committed ? 0 : files.length}
              saved={saved}
              project={project}
              save={save}
              workspaceChanged={workspaceChanged}
              blocked={blocked}
              dismiss={dismiss}
            />
          )}
        </div>
      )}
    </div>
  )
}
