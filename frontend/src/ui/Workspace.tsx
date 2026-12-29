import { EffortPicker } from './EffortPicker.js'
import { Usage } from './ExecutionStrip.js'
import { IsolationChoice } from './Allocation.js'
import { AgentIcon } from './Agent.js'
import {
  agentName,
  agentFor,
  automaticModel,
  isAutomatic,
  modelsFor,
  type Agent,
} from '../client/agents.js'
import { inspectPool, modelUsage, waitingFor } from '../client/pool.js'
import { enterToSend } from './enterToSend.js'
import {
  ArrowUp,
  FileSearch,
  CornerUpRight,
  ListChecks,
  Check,
  Layers2,
  Component,
  Hexagon,
  Folder,
  Sun,
  CircleCheck,
  CircleDashed,
  FolderOpen,
  GitBranch,
  Monitor,
  ShieldCheck,
} from 'lucide-react'
import type { Project, Snapshot } from '../contracts/argus.js'
import { Dropdown } from './Dropdown.js'
import type { Navigation } from './useNavigation.js'
import brand from './Argus.svg'
import codex from '@lobehub/icons-static-svg/icons/openai.svg'

export function CodexIcon({ size = 18 }: { size?: number }) {
  return <img className="codex" width={size} height={size} alt="" src={codex} />
}

export function Welcome({
  agentId = 'codex',
  agentLabel = 'Codex',
  count = 1,
  local,
  connected,
  pick,
  agent,
}: {
  agentId?: string
  agentLabel?: string
  count?: number
  local?: () => void
  connected: boolean
  pick: () => void
  agent: () => void
}) {
  return (
    <>
      <h2 className="toolbar">新建会话</h2>
      <div className="start">
        <div className="welcome" role="status">
          {connected ? <CircleCheck size={18} /> : <CircleDashed size={18} />}
          {connected
            ? count > 1
              ? '初始化完成，已选择 ' + count + ' 个入口'
              : '初始化完成，已接入 1 个 Agent'
            : '初始化完成，尚未接入 Agent'}
        </div>
        <section className="open">
          <div className="illustration" aria-hidden="true">
            <div className="ripple" />
            <div className="backfolder" />
            <div className="sheet">
              <img width={32} height={32} alt="" src={codex} />
            </div>
            <div className="frontfolder">
              <GitBranch size={32} />
            </div>
          </div>
          <h1>打开第一个项目</h1>
          <p>选择本地项目文件夹，开始你的第一个会话。</p>
          <button className="primary cta" onClick={pick}>
            <FolderOpen size={18} />
            打开本地项目
          </button>
          <div className="choice">
            {connected ? (
              <>
                默认使用 <AgentIcon id={agentId} /> {agentLabel}
              </>
            ) : (
              <button onClick={agent}>接入 Agent</button>
            )}
            {local ? (
              <button className="link" onClick={local}>
                使用默认目录
              </button>
            ) : (
              <span>仅选择模拟目录</span>
            )}
          </div>
        </section>
      </div>
    </>
  )
}

export function ProjectIcon({ id }: { id: string }) {
  return (
    <span className={'project-icon ' + id}>
      {id === 'orbit' ? (
        <svg width="20" height="20" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="6.7" fill="white" />
          <ellipse
            cx="12"
            cy="12"
            rx="11.8"
            ry="3.9"
            stroke="white"
            strokeWidth="1.6"
            transform="rotate(-33 12 12)"
            fill="none"
          />
        </svg>
      ) : id === 'pixel' ? (
        <Component size={18} />
      ) : id === 'slate' ? (
        <Hexagon size={18} />
      ) : id === 'folder' ? (
        <Folder size={18} />
      ) : id === 'nova' ? (
        <Sun size={18} />
      ) : (
        <Layers2 size={17} />
      )}
    </span>
  )
}
export function ProjectList({
  candidates,
  active,
  choose,
  busy,
}: {
  candidates: readonly Project[]
  active?: string
  choose: (p: Project) => void
  busy: boolean
}) {
  return (
    <>
      <p className="subtitle">仅选择模拟目录，Argus 不会访问本地文件。</p>
      <div className="list">
        {candidates.map((p) => (
          <button key={p.id} onClick={() => choose(p)} disabled={busy}>
            <ProjectIcon id={p.icon ?? p.id} />
            <span>
              {p.name}
              <small>{p.path}</small>
            </span>
            {p.id === active && <Check size={18} />}
          </button>
        ))}
      </div>
    </>
  )
}

export function Draft({
  state,
  project,
  nav,
}: {
  state: Snapshot
  project: Project
  nav: Navigation
}) {
  const { model, connected, session, select, text, edit, busy, agent, send, canSend, blocked } = nav
  const submit = () => {
    if (canSend) send()
  }
  const now = Date.now()
  const estimate = inspectPool(state, now, agentFor(model))
  function choices(agent: Agent) {
    const { model: candidate } = inspectPool(state, now, agent)
    const prefix = state.openCode ? agentName(agent) + ' · ' : ''
    return [
      {
        value: automaticModel(agent),
        label: '自动轮询',
        description: prefix + (candidate ? '预计使用 ' + candidate : '满载时排队'),
      },
      ...modelsFor(state, agent).map((value) => ({
        value,
        label: value,
        description: prefix + modelUsage(state, value),
      })),
    ]
  }
  return (
    <div className="draft">
      <DraftHeader
        agent={agentName(agentFor(model))}
        fill={(v) => edit(text ? text + '\n' + v : v)}
      >
        {session ? (
          <>
            <ProjectIcon id={project.icon ?? project.id} />
            {project.name}
          </>
        ) : (
          <Dropdown
            label="当前项目"
            heading="最近项目"
            value={project.id}
            options={state.projects.map((p) => ({
              value: p.id,
              label: p.name,
              description: p.path,
              icon: <ProjectIcon id={p.icon ?? p.id} />,
            }))}
            select={(id) => {
              const p = state.projects.find((p) => p.id === id)
              if (p) nav.choose(p, true)
            }}
            busy={nav.disabled}
          />
        )}
      </DraftHeader>
      <section className="composer">
        <textarea
          aria-label="任务草稿"
          placeholder="输入任务，按 Enter 发送，Shift + Enter 换行…"
          value={text}
          readOnly={busy}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => enterToSend(e, submit)}
        />
        <div>
          {!connected ? (
            <button className="link" onClick={agent}>
              接入 Codex
            </button>
          ) : session ? (
            <>
              <AgentIcon id={session.agentId} /> {agentName(session.agentId)} · {model}
            </>
          ) : (
            <Dropdown
              label="固定模型"
              heading={state.openCode ? 'Agent 与模型' : 'Codex 的模型'}
              value={model}
              options={[...choices('codex'), ...(state.openCode ? choices('opencode') : [])]}
              select={select}
              busy={nav.disabled}
              placement="below"
              prefix={
                <>
                  <AgentIcon id={agentFor(model)} /> {agentName(agentFor(model))}
                </>
              }
            />
          )}
          {!session && connected && (
            <IsolationChoice
              simulation
              checked={nav.isolated}
              disabled={busy}
              change={nav.setIsolated}
            />
          )}
          <EffortPicker />
          <button className="send" aria-label="发送" disabled={!canSend} onClick={submit}>
            <ArrowUp size={19} />
          </button>
        </div>
      </section>
      <footer>
        <Monitor size={15} />
        本地环境 {project.name} {project.branch}
        <ShieldCheck size={15} />
        默认权限
        {blocked ? (
          <span role="status">{blocked}</span>
        ) : (
          <span>
            {isAutomatic(model) && !estimate.model ? (
              waitingFor(estimate.checks) + '，发送后排队'
            ) : (
              <>
                预计使用 <b>{isAutomatic(model) ? estimate.model : model}</b>
              </>
            )}
          </span>
        )}
        <Usage />
      </footer>
    </div>
  )
}

export function DraftHeader({
  agent,
  fill,
  children,
}: {
  agent: string
  fill: (text: string) => void
  children: React.ReactNode
}) {
  return (
    <div className="draft-welcome">
      <img className="hero" width={46} height={46} src={brand} alt="" />
      <h1>开始新会话</h1>
      <div className="context">
        {children}
        <span>/</span>
        {agent}
      </div>
      <div className="prompt-list">
        {['排查筛选条件和页码丢失的原因', '检视当前分支的改动', '为列表页补充回归测试'].map(
          (v, i) => {
            const Icon = [FileSearch, GitBranch, ListChecks][i]!
            return (
              <button
                key={v}
                type="button"
                onClick={(e) => {
                  fill(v)
                  e.currentTarget.closest('.draft')?.querySelector('textarea')?.focus()
                }}
              >
                <Icon size={18} />
                {v}
                <CornerUpRight size={16} />
              </button>
            )
          },
        )}
      </div>
    </div>
  )
}
