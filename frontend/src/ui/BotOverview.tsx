import { useLayoutEffect, useRef, useState } from 'react'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  Layers,
  LockKeyhole,
  MessagesSquare,
  Pause,
  X,
} from 'lucide-react'
import { botOverview, paced } from '../client/overview.js'
import { currentBot } from '../client/bots.js'
import { localTime } from '../client/pool.js'
import { requestKey, type Navigation } from './useNavigation.js'
import { ProjectQuestion } from './ProjectQuestion.js'
import { ProjectIcon } from './Workspace.js'
import './overview.css'

const labels = [
  ['waiting', '等待决定'],
  ['running', '执行中'],
  ['queued', '待派发'],
  ['ended', '已结束'],
] as const

export function BotOverview({ nav, back }: { nav: Navigation; back: () => void }) {
  const { state, disabled } = nav
  const bot = currentBot(state)
  const { tasks, recent, waiting, held, unassigned } = botOverview(state, bot.id)
  const [full, expand] = useState(false)
  const [log, show] = useState(false)
  const close = useRef<HTMLButtonElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => close.current?.focus(), [])
  const current = waiting[0]?.pending
  const next = held[0]
  const enabled = paced(state, bot.id)
  const counts = labels.map(([key, label]) => ({
    key,
    label: unassigned.length && key === 'waiting' ? '需要处理' : label,
    count: tasks.filter((t) => t.group === key).length,
  }))
  const available = counts.filter((c) => c.count > 0)
  const title = (row: (typeof tasks)[number]) => row.session?.title || row.task.source
  const project = (id: string) => state.projects.find((p) => p.id === id)?.name
  const frozen = nav.disabled || !nav.online
  return (
    <section
      className="relay bot-overview"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return
        e.preventDefault()
        if (log) {
          show(false)
          toggle.current?.focus()
        } else back()
      }}
    >
      <header className="toolbar">
        <button ref={close} onClick={back}>
          <ArrowLeft size={15} />
          返回对话
        </button>
        <span className="relay-face" aria-hidden="true">
          <i />
          <i />
        </span>
        {bot.name}
        <span>后台任务</span>
      </header>
      <div className="overview-scroll">
        <div className="overview-page">
          <div className="overview-heading">
            <span className="relay-face" aria-hidden="true">
              <i />
              <i />
            </span>
            <div>
              <h1>后台任务</h1>
              <small>
                {tasks.length} 项任务　·　子会话独立执行
                {tasks.some((t) => t.task.schedule) && '　·　含自动轮询'}
              </small>
            </div>
            <div
              className="overview-log"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) show(false)
              }}
            >
              <button ref={toggle} aria-expanded={log} onClick={() => show(!log)}>
                <Activity size={16} />
                活动记录
                <ChevronDown size={14} />
              </button>
              {log && (
                <section tabIndex={-1} aria-label="最近的活动">
                  <div>
                    最近的活动
                    <button
                      aria-label="收起活动记录"
                      onClick={() => {
                        show(false)
                        toggle.current?.focus()
                      }}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  {!recent.length && <p>后续任务的进展会记录在这里。</p>}
                  {recent.map(({ row, event }) => (
                    <p key={row.batchId + '/' + row.index + '/' + event.seq}>
                      <CircleCheck size={14} />
                      <span>
                        {title(row)}
                        <small>
                          {event.label}
                          {event.label !== '待选项目' && ' · ' + project(row.task.projectId)}
                          {event.label !== '待选项目' && row.session && ' · ' + row.session.id}
                        </small>
                      </span>
                      <time title={new Date(event.at).toLocaleString('zh-CN')}>
                        {localTime(event.at)}
                      </time>
                    </p>
                  ))}
                </section>
              )}
            </div>
          </div>
          <div className="overview-summary">
            <div>
              <b>
                {current
                  ? '有 ' + waiting.length + ' 个决定待处理'
                  : unassigned.length
                    ? '请补充任务所属项目'
                    : '目前无需你处理'}
              </b>
              <small>
                {unassigned.length
                  ? (current ? '另有 ' : '') +
                    unassigned.length +
                    ' 项待选项目，选择后进入分析队列。'
                  : current
                    ? available.every((c) => c.key === 'waiting' || c.key === 'ended')
                      ? '所有未完成任务都在等待你的决定。'
                      : '每项单独确认，其他任务继续推进。'
                    : '普通进展会收进活动记录，不打断当前对话。'}
              </small>
            </div>
            {current && (
              <button
                className="primary"
                disabled={disabled}
                onClick={() => nav.reviewInbox(requestKey(current))}
              >
                查看待处理
                <ArrowRight size={15} />
              </button>
            )}
          </div>
          <div className="overview-chart" aria-hidden="true">
            {available.map((c) => (
              <i key={c.key} className={'stage-' + c.key} style={{ flex: c.count }} />
            ))}
          </div>
          <div className="overview-stats">
            {counts.map((c) => (
              <small key={c.key}>
                <i className={'stage-' + c.key} />
                {c.label} {c.count}
              </small>
            ))}
          </div>
          <div className="overview-priority">
            {unassigned.map((row) => (
              <ProjectQuestion key={row.batchId + '/' + row.index} row={row} nav={nav} />
            ))}
            {!full && (!unassigned.length || current) && (
              <>
                <div className="overview-label">
                  优先处理<small>{current ? '按派发顺序，最多显示 3 项' : '暂无待决定项'}</small>
                </div>
                {waiting.slice(0, 3).map(
                  ({ task, session, pending, batchId, index }) =>
                    pending &&
                    session && (
                      <button
                        key={batchId + '/' + index}
                        className="overview-decision"
                        disabled={disabled}
                        onClick={() => nav.reviewInbox(requestKey(pending))}
                      >
                        <span>
                          {pending.kind === 'question' ? (
                            <MessagesSquare size={19} />
                          ) : (
                            <LockKeyhole size={19} />
                          )}
                        </span>
                        <div>
                          <b>{session.title}</b>
                          <small>
                            {project(task.projectId)}　·　{session.id}　·　
                            {pending.kind === 'proposal'
                              ? '方案 v' + pending.reportVersion
                              : pending.kind === 'command'
                                ? '单次命令许可'
                                : '待回答'}
                          </small>
                        </div>
                        {pending.kind === 'proposal'
                          ? '核对方案'
                          : pending.kind === 'command'
                            ? '核对命令'
                            : '回答问题'}
                        <ChevronRight size={15} />
                      </button>
                    ),
                )}
              </>
            )}
            {tasks.length > unassigned.length && (
              <button
                className="overview-expand"
                aria-expanded={full}
                onClick={() => expand(!full)}
              >
                {full ? (
                  <>
                    <ChevronUp size={15} />
                    收起任务清单
                  </>
                ) : (
                  <>
                    <ChevronDown size={15} />
                    {unassigned.length
                      ? '展开其余 ' + (tasks.length - unassigned.length) + ' 项任务'
                      : '展开全部 ' + tasks.length + ' 项任务'}
                  </>
                )}
              </button>
            )}
            {full &&
              tasks
                .filter((row) => row.task.projectId)
                .map((row) => (
                  <button
                    key={row.batchId + '/' + row.index}
                    className="overview-item"
                    disabled={disabled || !row.session || row.session.archived}
                    onClick={() =>
                      row.pending
                        ? nav.reviewInbox(requestKey(row.pending))
                        : row.session && nav.locate(row.session)
                    }
                  >
                    <ProjectIcon id={row.task.projectId} />
                    <small>{row.session?.id || '未分配'}</small>
                    <b>{title(row)}</b>
                    <small>{project(row.task.projectId)}</small>
                    <span className={'stage-' + row.group}>{row.label}</span>
                  </button>
                ))}
          </div>
          <div className="overview-pace">
            <div>
              <Layers size={18} />
              <b>待处理积压时，放慢新任务派发</b>
              <button
                role="switch"
                aria-label="放慢新任务派发"
                disabled={frozen}
                aria-checked={enabled}
                onClick={() =>
                  nav.botAction({ type: 'relayPace', botId: bot.id, enabled: !enabled })
                }
              >
                <i>{enabled && <Check size={10} />}</i>
              </button>
            </div>
            <small>
              {enabled
                ? '同一批有至少 2 个待决定项时，等运行中的任务结束再继续轮询。'
                : '按空闲模型正常派发，不因待决定项积压而放慢。'}
            </small>
            {state.relay?.paused ? (
              <div>
                <Pause size={15} />
                队列等待手动继续，请返回对话处理。
              </div>
            ) : (
              next && (
                <div>
                  <Pause size={15} />
                  <span>
                    {held.length} 项暂缓，下一项为「{title(next)}」
                  </span>
                  <button
                    disabled={frozen}
                    onClick={() =>
                      nav.botAction({
                        type: 'relayRelease',
                        botId: bot.id,
                        batchId: next.batchId,
                        index: next.index,
                      })
                    }
                  >
                    仍然派发此项
                    <ChevronRight size={14} />
                  </button>
                </div>
              )
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
