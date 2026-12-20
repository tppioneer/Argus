import { createPortal } from 'react-dom'
import { ArrowLeft, Check, Clock3, GitBranch, History, Timer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { agentFor, agentName, type Agent } from '../client/agents.js'
import { localTime, waitingFor } from '../client/pool.js'
import type { PoolCheck, Schedule, Snapshot } from '../contracts/argus.js'
import { Dialog } from './Controls.js'
import { AgentIcon } from './Agent.js'
import './schedule.css'

type Entry = {
  key: string
  agent: Agent
  title: string
  projectId: string
  schedule: Schedule
  sessionId?: string
  paused?: boolean
}

function records(state: Snapshot, botId?: string) {
  const entries: Entry[] = []
  if (!botId) {
    for (const s of state.sessions)
      if (s.schedule)
        entries.push({
          key: s.id,
          agent: s.agentId,
          sessionId: s.id,
          title: s.title,
          projectId: s.projectId,
          schedule: s.schedule,
          paused: s.assignment?.paused,
        })
  }
  const relay = state.relay
  for (const batch of relay?.batches ?? []) {
    if (botId && (batch.botId ?? 'default') !== botId) continue
    batch.items.forEach((task, index) => {
      if (task.schedule)
        entries.push({
          key: batch.id + '/' + index,
          agent: agentFor(task.modelId),
          sessionId: task.sessionId,
          title: task.source,
          projectId: task.projectId,
          schedule: task.schedule,
          paused: !task.sessionId && relay?.paused,
        })
    })
  }
  return entries.sort((a, b) => b.schedule.requestedAt - a.schedule.requestedAt)
}

function explanation(step: PoolCheck) {
  switch (step.kind) {
    case 'limited':
      return '暂时受限，预计 ' + localTime(step.until) + ' 恢复。'
    case 'occupied':
      return '已有 ' + step.count + ' 个会话在运行。'
    case 'capacity':
      return '同时分配的 ' + step.limit + ' 个名额已满。'
    case 'unavailable':
      return '等待可用模型。'
    case 'assigned':
      return '有空闲名额，已为此任务分配。'
  }
}

function result(entry: Entry) {
  const picked = entry.schedule.assigned?.checks.find((c) => c.kind === 'assigned')
  return picked?.model ?? (entry.paused ? '排队已暂停' : '排队中')
}

function RecordDetail({ entry, state }: { entry: Entry; state: Snapshot }) {
  const { schedule } = entry
  const session = state.sessions.find(
    (s) => s.id === entry.sessionId && s.projectId === entry.projectId,
  )
  const project = state.projects.find((p) => p.id === entry.projectId)
  const checks = schedule.assigned?.checks ?? schedule.waiting ?? []
  return (
    <div className="schedule-detail" key={entry.key}>
      <div className="schedule-meta">
        <Clock3 size={15} />
        {new Date(schedule.requestedAt).toLocaleString('zh-CN', { hour12: false })}
        <span>·</span>
        {project?.name}
        <span>·</span>自动轮询
      </div>
      <h3>{entry.title}</h3>
      <div className="schedule-result">
        <AgentIcon id={entry.agent} />
        {agentName(entry.agent)} <b>{result(entry)}</b>
        {schedule.assigned ? (
          <span>{localTime(schedule.assigned.at)} 已分配</span>
        ) : (
          <span>{entry.paused ? '等待手动继续' : waitingFor(schedule.waiting)}</span>
        )}
      </div>
      {schedule.assigned && schedule.waiting && (
        <div className="schedule-delay">
          <Timer size={16} />
          <div>
            <b>
              曾排队 {Math.max(0, Math.round((schedule.assigned.at - schedule.requestedAt) / 1000))}{' '}
              秒
            </b>
            <p>
              {schedule.waiting
                .map((check) => ('model' in check ? check.model + ' · ' : '') + explanation(check))
                .join(' ')}
            </p>
          </div>
        </div>
      )}
      <h4>{schedule.assigned ? '分配时的轮询过程' : '轮询过程'}</h4>
      {!checks.length && <p>等待前序任务进入下一阶段。</p>}
      <ol>
        {checks.map((check, index) => {
          const picked = check.kind === 'assigned'
          return (
            <li key={index} className={picked ? 'picked' : ''}>
              <i>{picked ? <Check size={13} /> : index + 1}</i>
              <div>
                <b>{'model' in check ? check.model : agentName(entry.agent) + ' 轮询池'}</b>
                <span>
                  {picked
                    ? '已分配'
                    : check.kind === 'limited'
                      ? '暂时受限'
                      : check.kind === 'occupied'
                        ? '已占用'
                        : '等待'}
                </span>
                <p>{explanation(check)}</p>
              </div>
            </li>
          )
        })}
      </ol>
      {session && schedule.assigned && (
        <div className="schedule-work">
          <GitBranch size={16} />
          <div>
            {session.id} · {session.modelId}
            <p>
              {session.workspace?.branch ?? project?.branch} ·{' '}
              {session.workspace ? '独立工作区' : '项目工作区'}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

export function ScheduleLog({ state, botId }: { state: Snapshot; botId?: string }) {
  const [selected, select] = useState<string | null>(null)
  const entries = useMemo(() => records(state, botId), [state, botId])
  const active = entries.find((r) => r.key === selected) ?? entries[0]
  if (!active) return null
  const close = () => select(null)
  return (
    <>
      <button className="schedule-open" onClick={() => select(entries[0]!.key)}>
        <History size={16} />
        调度记录
      </button>
      {selected !== null &&
        createPortal(
          <Dialog title="调度记录" close={close}>
            <section className="schedule-view">
              <div className="schedule-list">
                <div>
                  <b>最近分配 · {entries.length}</b>
                  <small>提交时间 ↓</small>
                </div>
                {entries.map((entry) => (
                  <button
                    key={entry.key}
                    aria-pressed={entry.key === active.key}
                    onClick={() => select(entry.key)}
                  >
                    <b>{entry.title}</b>
                    <small>{localTime(entry.schedule.requestedAt)}</small>
                    <span>
                      {entry.schedule.assigned ? (
                        <AgentIcon id={entry.agent} size={14} />
                      ) : (
                        <Timer size={14} />
                      )}
                      {result(entry)}
                    </span>
                  </button>
                ))}
              </div>
              <RecordDetail entry={active} state={state} />
            </section>
            <footer>
              <small>Mock · 模拟数据</small>
              <button onClick={close}>
                <ArrowLeft size={15} />
                {botId ? '返回会话' : '返回设置'}
              </button>
            </footer>
          </Dialog>,
          document.body,
        )}
    </>
  )
}
