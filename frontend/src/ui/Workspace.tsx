import {
  ArrowUp,
  Bot,
  Check,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  FolderOpen,
  GitBranch,
  Monitor,
  ShieldCheck,
} from 'lucide-react'
import type { Project, Session } from '../contracts/argus.js'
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
      <FolderOpen size={16} />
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

type DraftProps = {
  project: Project
  pick: () => void
  model: string
  models: string[]
  select: (model: string) => void
  connected: boolean
  agent: () => void
  text: string
  edit: (s: string) => void
  busy: boolean
}
export function Draft({
  project,
  pick,
  model,
  models,
  select,
  connected,
  agent,
  text,
  edit,
  busy,
}: DraftProps) {
  return (
    <div className="draft">
      <img className="hero" width={60} height={60} src={brand} alt="" />
      <h1>今天想完成什么？</h1>
      <div className="context">
        <button onClick={pick} title={project.path}>
          <ProjectIcon id={project.id} />
          {project.name}
          <ChevronDown size={15} />
        </button>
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
          placeholder="输入任务，暂存为当前窗口草稿…"
          value={text}
          onChange={(e) => edit(e.target.value)}
        />
        <div>
          {connected ? (
            <label>
              <CodexIcon size={17} />
              Codex
              <select
                aria-label="固定模型"
                value={model}
                onChange={(e) => select(e.target.value)}
                disabled={busy || !models.length}
              >
                {!model && <option value="">选择模型</option>}
                {models.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          ) : (
            <button className="link" onClick={agent}>
              接入 Agent
            </button>
          )}
          <button className="send" aria-label="暂未开放发送" disabled>
            <ArrowUp size={19} />
          </button>
        </div>
      </section>
      <footer>
        <Monitor size={15} />
        本地环境
        <ShieldCheck size={15} />
        默认权限<span>草稿仅在当前窗口保留，暂未开放发送</span>
      </footer>
    </div>
  )
}

export function Restored({ session }: { session: Session }) {
  return (
    <>
      <h2 className="toolbar">{session.title}</h2>
      <article>
        <p>Codex · {session.modelId}</p>
        {session.messages.map((m) => (
          <section key={m.id}>
            <b>{m.role === 'user' ? '你' : m.role === 'agent' ? 'Codex' : '工作记录'}</b>
            <p>{m.text}</p>
          </section>
        ))}
        {session.pending && (
          <p>
            待处理 ·{' '}
            {session.pending.kind === 'question'
              ? session.pending.prompt
              : session.pending.kind === 'proposal'
                ? '方案审批'
                : '命令许可'}
          </p>
        )}
      </article>
    </>
  )
}
