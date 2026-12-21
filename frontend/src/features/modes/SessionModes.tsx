import React, { useEffect, useRef } from 'react'
import {
  Bot,
  Columns2,
  Network,
  Check,
  ChevronDown,
  GitBranch,
  GitFork,
  Plus,
  SlidersHorizontal,
  UsersRound,
  ArrowRight,
  X,
} from 'lucide-react'
import './sessionModes.css'
import { AUTO, type SessionPool } from './sessionPool'
import type { Agent, Mode, Plan } from './types'
import { zoneLabel } from './GuardedSession'

type ParticipantsProps = {
  mode: Mode
  nonGit: boolean
  agents: Agent[]
  members: Agent[]
  pools: Record<string, SessionPool>
  modelOf: (agent: Agent) => string
  assign: (id: string, model: string) => void
  toggle: (id: string) => void
  leader?: string
  lead: (id: string) => void
  manage: () => void
}

type PreviewProps = {
  plan: Plan
  close: () => void
  simulate: () => void
  finish: () => void
  example: (() => void) | null
}

const modes: { id: Mode; label: string; icon: typeof Bot }[] = [
  { id: 'single', label: '单个 Agent', icon: Bot },
  { id: 'compare', label: '并行对比', icon: Columns2 },
  { id: 'team', label: '团队协作', icon: Network },
]
export function ModeTabs({ mode, change }: { mode: Mode; change: (mode: Mode) => void }) {
  const focus = useRef<(HTMLButtonElement | null)[]>([])
  function key(e: React.KeyboardEvent<HTMLButtonElement>, i: number) {
    const count = modes.length
    const n = {
      ArrowLeft: (i + count - 1) % count,
      ArrowRight: (i + 1) % count,
      Home: 0,
      End: count - 1,
    }[e.key]
    if (n === undefined) return
    e.preventDefault()
    change(modes[n].id)
    focus.current[n]?.focus()
  }
  return (
    <div className="sm-tabs" role="radiogroup" aria-label="工作模式">
      {modes.map(({ id, label, icon: Icon }, i) => (
        <button
          key={id}
          ref={(node) => {
            focus.current[i] = node
          }}
          type="button"
          role="radio"
          aria-checked={mode === id}
          tabIndex={mode === id ? 0 : -1}
          onClick={() => change(id)}
          onKeyDown={(e) => key(e, i)}
        >
          <Icon size={16} />
          {label}
        </button>
      ))}
    </div>
  )
}

export function Participants({
  mode,
  nonGit,
  agents,
  members,
  pools,
  modelOf,
  assign,
  toggle,
  leader,
  lead,
  manage,
}: ParticipantsProps) {
  const style: React.CSSProperties & { '--columns': number } = {
    '--columns': Math.max(agents.length, 2),
  }
  const team = mode === 'team'
  return (
    <div className="sm-participants">
      <div className="sm-grid" style={style}>
        {agents.map((a) => {
          const on = members.includes(a)
          const primary = leader === a.id
          const pool = pools[a.id]
          const locked = !pool.next
          const blocked =
            on && pool.models.some((m) => m.name === modelOf(a) && m.enabled === false)
          return (
            <article key={a.id} className={'sm-person ' + (on ? 'included' : '')}>
              <button
                className="sm-name"
                role="checkbox"
                aria-label={a.name}
                aria-checked={on}
                disabled={locked}
                onClick={() => toggle(a.id)}
              >
                <img width="22" height="22" alt="" src={a.icon} />
                <strong>{a.name}</strong>
                <span className="sm-tick">{on && <Check size={12} />}</span>
              </button>
              <div className="sm-model">
                <select
                  aria-label={a.name + ' 模型'}
                  disabled={!on}
                  value={modelOf(a)}
                  onChange={(e) => assign(a.id, e.target.value)}
                >
                  <option value={AUTO} disabled={locked}>
                    {AUTO}
                  </option>
                  {pools[a.id].models.map((m) => (
                    <option
                      key={m.name}
                      value={m.name}
                      label={m.zone ? m.name + ' · ' + zoneLabel[m.zone] : m.name}
                      disabled={m.enabled === false}
                    >
                      {m.name}
                      {m.zone && ' · ' + zoneLabel[m.zone]}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} />
              </div>
              {locked || blocked ? (
                <div className="sm-next sm-locked">
                  {locked ? '没有可用模型' : '请更换受限模型'}
                </div>
              ) : (
                on &&
                modelOf(a) === AUTO && (
                  <div className="sm-next">
                    预计使用 {pool.next?.name}
                    {pool.next?.zone && ' · ' + zoneLabel[pool.next.zone]}
                  </div>
                )
              )}
              {team ? (
                <div className="sm-role">
                  {on && primary ? (
                    <b>主控 Agent</b>
                  ) : on ? (
                    <>
                      <span>协作成员</span>
                      <button onClick={() => lead(a.id)} aria-label={'将 ' + a.name + ' 设为主控'}>
                        设为主控
                      </button>
                    </>
                  ) : (
                    <span>未参与</span>
                  )}
                </div>
              ) : (
                <div className="sm-role">
                  {!nonGit && <GitBranch size={14} />}
                  {on ? (nonGit ? '独立目录' : 'compare/' + a.id) : '未参与'}
                </div>
              )}
            </article>
          )
        })}
        {agents.length < 2 && (
          <button className="sm-person sm-extra" onClick={manage}>
            <Plus size={21} />
            接入 Agent
          </button>
        )}
      </div>
      <div className="sm-tip">
        {team ? <UsersRound size={15} /> : <GitFork size={15} />}
        {members.length < 2
          ? '请至少选择两个 Agent'
          : team
            ? '主控 Agent 负责任务拆分和结果汇总'
            : nonGit
              ? '每个 Agent 使用独立的工作目录'
              : '从同一分支出发，每个 Agent 使用独立的 Git worktree'}
        {agents.length >= 2 && (
          <button onClick={manage}>
            <SlidersHorizontal size={14} />
            设置 Agent 与模型
          </button>
        )}
      </div>
    </div>
  )
}

export function ModePreview({ plan, close, simulate, finish, example }: PreviewProps) {
  const { mode, project, draft, assignments, leader, effort, id, ended } = plan
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = box.current
    d?.showModal()
    return () => d?.close()
  }, [])
  const label = modes.find((m) => m.id === mode)?.label
  const auto = assignments.some((a) => a.auto)
  return (
    <dialog
      ref={box}
      aria-label={id ? '会话详情' : '任务预览'}
      className="dr-popup sm-dialog"
      onCancel={close}
      onClick={(e) => {
        if (e.target === box.current) close()
      }}
    >
      <div className="dr-content">
        <header>
          <div>
            <h2>
              {label} · {id ? (ended ? '已停止' : '运行中') : '任务预览'}
            </h2>
            <p>
              {project}
              {!plan.nonGit && '　/　main'}　·　推理强度 {effort}
            </p>
          </div>
          <div className="push" />
          <button onClick={close} aria-label="关闭">
            <X size={16} />
          </button>
        </header>
        <div className="sm-text">
          {draft}
          {plan.attachment && <div>附件 · {plan.attachment}</div>}
        </div>
        {assignments.map((a) => (
          <div key={a.id} className="sm-result">
            <img src={a.icon} alt="" width="21" height="21" />
            <div>
              {a.name}
              <small>
                {a.model}
                {a.zone && ' · ' + zoneLabel[a.zone]}
              </small>
            </div>
            {a.auto && <b>{AUTO}</b>}
            <span>
              {mode === 'single'
                ? id
                  ? ended
                    ? '已释放'
                    : '占用 1 个会话'
                  : a.active
                    ? a.active + ' 个会话占用'
                    : '当前空闲'
                : mode === 'compare'
                  ? plan.nonGit
                    ? '独立目录'
                    : 'compare/' + a.id
                  : leader === a.id
                    ? '主控 Agent'
                    : '协作成员'}
            </span>
          </div>
        ))}
        {!id && auto && (
          <div className="sm-reason">优先选择占用会话最少的模型，数量相同时轮流分配。</div>
        )}
        <div className="sm-preview-note">
          {id
            ? ended
              ? '本次分析已停止，会话记录已保留。'
              : '停止本次分析后释放模型占用，保留会话记录。'
            : '仅模拟会话占用，不调用模型或修改项目文件。'}
        </div>
        <div className="dr-footer">
          {!id && <button onClick={close}>返回编辑</button>}
          {example && (
            <button className="sm-open-example" onClick={example}>
              查看示例
              <ArrowRight size={15} />
            </button>
          )}
          {id ? (
            !ended && (
              <button className="primary sm-end" onClick={finish}>
                停止本次分析
              </button>
            )
          ) : (
            <button className="primary sm-assign" onClick={simulate}>
              开始执行
              <ArrowRight size={15} />
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
}
