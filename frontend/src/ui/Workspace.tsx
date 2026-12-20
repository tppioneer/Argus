import { AgentIcon } from './Agent.js'
import { agentName } from '../client/agents.js'
import { agentFor, secondModel } from '../client/agents.js'
import { availableModel, auto, occupancy } from '../client/pool.js'
import { enterToSend } from './enterToSend.js'
import {
  ArrowUp,
  Bot,
  Check,
  Layers2,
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
  connected,
  pick,
  agent,
}: {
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
          {connected ? '初始化完成，已接入 1 个 Agent' : '初始化完成，尚未接入 Agent'}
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
                默认使用 <CodexIcon size={17} /> Codex
              </>
            ) : (
              <button onClick={agent}>接入 Agent</button>
            )}
            <span>仅选择模拟目录</span>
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
            <ProjectIcon id={p.id} />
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
  return (
    <div className="draft">
      <img className="hero" width={60} height={60} src={brand} alt="" />
      <h1>今天想完成什么？</h1>
      <div className="context">
        {session ? (
          <>
            <ProjectIcon id={project.id} />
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
              icon: <ProjectIcon id={p.id} />,
            }))}
            select={(id) => {
              const p = state.projects.find((p) => p.id === id)
              if (p) nav.choose(p, true)
            }}
            busy={nav.disabled}
          />
        )}
        <GitBranch size={16} />
        {project.branch}
      </div>
      <div className="mode">
        <Bot size={17} />
        单个 Agent
      </div>
      <section className="composer">
        <textarea
          aria-label="任务草稿"
          placeholder="输入任务，按 Enter 发送，Shift + Enter 换行…"
          value={text}
          readOnly={busy}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => enterToSend(e, send)}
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
              options={[
                ...(state.openCode
                  ? [
                      {
                        value: secondModel,
                        label: secondModel,
                        description: 'OpenCode',
                        icon: <AgentIcon id="opencode" />,
                      },
                    ]
                  : []),
                {
                  value: auto,
                  label: '自动轮询',
                  description: availableModel(state)
                    ? '预计使用 ' + availableModel(state)
                    : '满载时排队',
                },
                ...state.codex.models.map((value) => ({
                  value,
                  label: value,
                  description: occupancy(state, value)
                    ? occupancy(state, value) + ' 个会话'
                    : '空闲',
                })),
              ]}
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
          <button className="send" aria-label="发送" disabled={!canSend} onClick={send}>
            <ArrowUp size={19} />
          </button>
        </div>
      </section>
      <footer>
        <Monitor size={15} />
        本地环境
        <ShieldCheck size={15} />
        默认权限
        {blocked ? (
          <span role="status">{blocked}</span>
        ) : (
          <span>
            {model === auto && !availableModel(state) ? (
              '轮询池忙，发送后排队'
            ) : (
              <>
                预计使用 <b>{model === auto ? availableModel(state) : model}</b>
              </>
            )}
          </span>
        )}
      </footer>
    </div>
  )
}
