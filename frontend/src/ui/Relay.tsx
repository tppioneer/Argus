import { BotReports, ReportPicker } from './BotReports.js'
import { BotOverview } from './BotOverview.js'
import { batchOverview } from '../client/overview.js'
import { ScheduleLog } from './ScheduleLog.js'
import { waitingFor } from '../client/pool.js'
import { BotSelector } from './Catalog.js'
import { currentBot } from '../client/bots.js'
import { AgentIcon } from './Agent.js'
import { agentName } from '../client/agents.js'
import { agentFor, type Agent } from '../client/agents.js'
import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  ListTodo,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  Folder,
  Layers3,
  ListChecks,
  MessagesSquare,
  ShieldCheck,
} from 'lucide-react'
import { Dialog } from './Controls.js'
import { Dropdown } from './Dropdown.js'
import { ProjectIcon } from './Workspace.js'
import { enterToSend } from './enterToSend.js'
import type { Navigation } from './useNavigation.js'
import type { RelayInput, Report } from '../contracts/argus.js'
import { progress, relayResult, relaySources, relayTasks, sourceFor } from '../client/relay.js'
import './relay.css'

function Mascot() {
  return (
    <span className="relay-face" aria-hidden="true">
      <i />
      <i />
    </span>
  )
}
const ask =
  /^(?:汇总|查看|查询|还有|哪些|进度|结果|现在|收集|看看|帮我看看|目前|有多少|任务进度).*(?:进度|情况|完成|待处理|待确认|确认|结果|状态|任务|多少)|^(?:进度|结果|汇总)[？?。]?$/
export function Relay({ nav }: { nav: Navigation }) {
  const { state, botText, editBot, disabled } = nav
  const bot = currentBot(state)
  const batches = (state.relay?.batches ?? []).filter((b) => (b.botId ?? 'default') === bot.id)
  const [reading, read] = useState<Report[]>([])
  const tasks = relayTasks(state)
  const reports = relaySources(state).filter((s) => !tasks.some((t) => t.reportId === s.report.id))
  const [choosing, pick] = useState(false)
  const drafted = new Set(
    choosing ? botText.split(/\r?\n/).map((line) => sourceFor(state, line)?.report.id) : [],
  )
  const [worker, setWorker] = useState<Agent>('codex')
  const [mode, setMode] = useState('serial')
  const [scope, setScope] = useState('')
  const [review, setReview] = useState<RelayInput[]>([])
  const [held, setHeld] = useState<ReadonlySet<number>>(new Set())
  const selected = review.filter((_, i) => !held.has(i))
  const independent = selected.filter((row) => !row.reportId)
  const sharedProject = independent.every((row) => row.projectId === independent[0]?.projectId)
    ? (independent[0]?.projectId ?? '')
    : ''
  function toggleRow(i: number) {
    setHeld((old) => {
      const next = new Set(old)
      if (next.has(i)) next.delete(i)
      else next.add(i)
      return next
    })
  }
  function sendSelection() {
    if (!selected.length) return
    const remaining = review
      .filter((_, i) => held.has(i))
      .map((row) => row.source)
      .join('\n')
    nav.postBot(selected, done, mode === 'pool', worker, remaining)
  }
  const input = useRef<HTMLTextAreaElement>(null)
  const reader = useRef<HTMLDivElement>(null)
  const projects = state.projects.map((p) => ({
    value: p.id,
    label: p.name,
    description: p.path,
    icon: <ProjectIcon id={p.id} />,
  }))
  const blocked = disabled || !nav.online || !nav.connected || !state.codex.models.length
  const empty = !batches.length
  const [dashboard, openDashboard] = useState(false)
  const prior = useRef<{
    top: number
    start: number
    end: number
    direction: HTMLTextAreaElement['selectionDirection']
  } | null>(null)
  function openTasks() {
    const el = input.current
    if (el)
      prior.current = {
        top: reader.current?.scrollTop ?? 0,
        start: el.selectionStart,
        end: el.selectionEnd,
        direction: el.selectionDirection,
      }
    openDashboard(true)
  }
  useLayoutEffect(() => {
    const pos = prior.current
    if (dashboard || !pos) return
    if (reader.current) reader.current.scrollTop = pos.top
    input.current?.focus({ preventScroll: true })
    input.current?.setSelectionRange(pos.start, pos.end, pos.direction)
    prior.current = null
  }, [dashboard])

  useLayoutEffect(() => {
    const el = reader.current
    if (el && batches.length > 1) el.scrollTop = el.scrollHeight
  }, [batches.length])
  function fill(s: string) {
    editBot(s)
    input.current?.focus()
  }
  function done() {
    setReview([])
    requestAnimationFrame(() => input.current?.focus())
  }
  function next() {
    if (blocked || !botText.trim()) return
    const lines = botText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (lines.length === 1 && ask.test(lines[0]!) && !/\.md$/i.test(lines[0]!)) {
      nav.postBot([], done)
      return
    }
    const used = new Set<string>()
    const rows: RelayInput[] = []
    for (const source of lines) {
      const linked = sourceFor(state, source)
      if (linked) {
        if (used.has(linked.report.id)) continue
        used.add(linked.report.id)
        rows.push({ source, projectId: linked.project.id, reportId: linked.report.id })
      } else rows.push({ source, projectId: scope })
    }
    setHeld(new Set())
    setReview(rows)
  }
  function problem(r: RelayInput) {
    if (!r.reportId) return ''
    if (tasks.some((t) => t.reportId === r.reportId)) return '已在任务列表中'
    if (sourceFor(state, r.source)?.report.id !== r.reportId) return '报告已更新，请重新选择'
    return ''
  }
  const selectedReports = selected.flatMap((row) => {
    if (!row.reportId || problem(row)) return []
    const link = reports.find((r) => r.report.id === row.reportId && r.project.id === row.projectId)
    return link ? [link.report] : []
  })
  const examples = bot.examples.map((e, i) => ({
    ...e,
    Icon: [FileText, Layers3, ListChecks][i] ?? FileText,
    click: () => (e.input.trim() ? fill(e.input) : pick(true)),
  }))
  if (dashboard) return <BotOverview nav={nav} back={() => openDashboard(false)} />
  const heldTasks = new Set(
    batches
      .filter((batch) => batch.items.some((t) => !t.sessionId))
      .flatMap((batch) =>
        batchOverview(state, batch)
          .rows.filter((row) => row.held)
          .map((row) => row.task),
      ),
  )
  return (
    <div className={'relay ' + (empty ? 'relay-empty' : '')}>
      <header className="toolbar">
        <Mascot />
        <BotSelector nav={nav} />
        {batches.some((b) => b.items.length > 0) && (
          <button className="overview-link" onClick={openTasks}>
            <ListTodo size={16} />
            后台任务
          </button>
        )}
        <ScheduleLog state={state} botId={bot.id} />
        <button className="relay-back" onClick={() => nav.openBot(false)}>
          返回工作台
        </button>
      </header>
      {empty ? (
        <div className="relay-welcome">
          <Mascot />
          <h1>你好，Alex</h1>
          <p>发来本地报告或问题标题，我来分发任务、收集结果。</p>
        </div>
      ) : (
        <div className="relay-scroll" ref={reader}>
          {batches.map((batch) => {
            const rows = batch.items.map((task) => ({ task, ...relayResult(state, task) }))
            const files = rows.flatMap((row) => (row.report ? [row.report] : []))
            return (
              <article key={batch.id}>
                <p className="relay-user">{batch.text}</p>
                <div className="relay-response">
                  <Mascot />
                  <b>{bot.name}</b>
                </div>
                <p>
                  {batch.items.length
                    ? batch.reply
                    : batch === batches.at(-1)
                      ? '当前进度 · ' + progress(state, bot.id)
                      : '查询时 · ' + batch.reply}
                </p>
                {batch.items.length > 0 && (
                  <div className="relay-list">
                    <header>
                      <ListChecks size={17} />
                      任务进度 <small>{batch.items.length} 项</small>
                      {files.length > 0 && (
                        <button className="bot-read" onClick={() => read(files)}>
                          <FileText size={15} />
                          查看报告 · {files.length}
                        </button>
                      )}
                    </header>
                    {rows.map(({ task, session, report, result, status }, i) => {
                      const p = state.projects.find((p) => p.id === task.projectId)
                      return (
                        <div key={i} className="relay-row">
                          <ProjectIcon id={task.projectId} />
                          <div>
                            <strong title={task.source}>{session?.title || task.source}</strong>
                            <small>
                              {p?.name} · {agentName(session?.agentId ?? agentFor(task.modelId))} ·{' '}
                              {heldTasks.has(task)
                                ? '待决定项积压，暂缓轮询'
                                : task.modelId === 'auto'
                                  ? state.relay?.paused
                                    ? '等待手动继续'
                                    : waitingFor(task.schedule?.waiting)
                                  : task.modelId}
                              {session?.workspace && ' · ' + session.workspace.branch}
                              {session && ' · ' + session.id}
                              {report && ' · 方案 v' + report.version}
                            </small>
                            {result && (
                              <small>
                                {result.changes.length} 个文件 · {result.verification.output}
                              </small>
                            )}
                          </div>
                          <span
                            className={
                              status.startsWith('待')
                                ? 'attention'
                                : result?.verification.status === 'passed'
                                  ? 'ok'
                                  : ''
                            }
                          >
                            {heldTasks.has(task) ? '暂缓派发' : status}
                          </span>
                          {session && (
                            <button disabled={disabled} onClick={() => nav.locate(session)}>
                              {result ? '查看结果' : report ? '查看方案' : '打开会话'}
                              <ArrowUpRight size={13} />
                            </button>
                          )}
                        </div>
                      )
                    })}
                    <footer>
                      <ShieldCheck size={14} />
                      未确认的任务保持只读，修改和验证分别授权。
                    </footer>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
      <div className="relay-compose">
        {state.relay?.paused && (
          <p role="status">
            未派发任务已暂停。
            <button disabled={blocked} onClick={nav.resumeBot}>
              继续分发
            </button>
          </p>
        )}
        <div className="relay-box">
          <textarea
            aria-label={'向' + bot.name + '发送消息'}
            ref={input}
            value={botText}
            placeholder={
              empty
                ? '粘贴报告路径，或输入问题标题，每行一项…'
                : '追加报告或问题标题，也可以询问进度…'
            }
            onChange={(e) => editBot(e.target.value)}
            onKeyDown={(e) => enterToSend(e, next)}
          />
          <div>
            <Folder size={16} />
            <Dropdown
              label="项目范围"
              heading="默认项目"
              value={scope}
              options={[{ value: '', label: '项目（可选）' }, ...projects]}
              busy={disabled}
              select={setScope}
            />
            <span>子 Agent</span>
            <Dropdown
              label="子 Agent"
              heading="已接入的 Agent"
              prefix={<AgentIcon id={worker} />}
              value={worker}
              options={[
                { value: 'codex', label: 'Codex' },
                ...(state.openCode ? [{ value: 'opencode', label: 'OpenCode' }] : []),
              ]}
              busy={disabled}
              select={(v) => {
                setWorker(v === 'opencode' ? 'opencode' : 'codex')
                setMode('serial')
              }}
            />
            <Dropdown
              label="调度方式"
              heading="新分析任务"
              value={mode}
              busy={disabled || worker !== 'codex'}
              options={[
                { value: 'serial', label: '串行' },
                { value: 'pool', label: '自动轮询', description: '空闲模型并行 · 独立工作区' },
              ]}
              select={setMode}
            />
            <button className="relay-add" onClick={() => pick(true)}>
              <MessagesSquare size={16} />
              从会话添加
            </button>
            <button
              className="relay-send primary"
              aria-label={'发送给' + bot.name}
              disabled={blocked || !botText.trim()}
              onClick={next}
            >
              <ArrowUp size={20} />
            </button>
          </div>
        </div>
        <small>模拟登录样例 · 仅关联工作台内的报告，不读取本地文件。</small>
      </div>
      {empty && (
        <div className="relay-examples">
          <p>试试这样问</p>
          <div>
            {examples.map(({ title, text, Icon, click }) => (
              <button key={title} onClick={click}>
                <span>
                  <Icon size={16} />
                  {title}
                  <ArrowUpRight size={15} />
                </span>
                {text}
              </button>
            ))}
          </div>
        </div>
      )}
      {choosing && (
        <ReportPicker
          sources={reports.filter(({ report }) => !drafted.has(report.id))}
          close={() => pick(false)}
          preview={read}
          add={(paths) => {
            pick(false)
            fill([botText.trim(), ...paths].filter(Boolean).join('\n'))
          }}
        />
      )}
      {review.length > 0 && (
        <Dialog title="核对来源与项目" busy={disabled} close={() => setReview([])}>
          <div className="relay-review">
            {review.filter((row) => !row.reportId).length > 1 && projects.length > 0 && (
              <section className="relay-group">
                <div>
                  <strong>批量选择项目</strong>
                  <small>仅用于勾选的 {independent.length} 项独立分析，修改需另行确认。</small>
                </div>
                <Dropdown
                  label="批量选择项目"
                  heading="为勾选的独立分析指定项目"
                  busy={disabled || !independent.length}
                  options={projects}
                  triggerLabel={!sharedProject ? '选择项目' : undefined}
                  value={sharedProject}
                  select={(projectId) =>
                    setReview((old) =>
                      old.map((row, i) =>
                        row.reportId || held.has(i) ? row : { ...row, projectId },
                      ),
                    )
                  }
                />
              </section>
            )}
            {review.map((row, i) => (
              <div key={i} className={held.has(i) ? 'relay-held' : ''}>
                <label className="relay-choice">
                  {review.length > 1 && (
                    <input
                      type="checkbox"
                      checked={!held.has(i)}
                      disabled={disabled}
                      onChange={() => toggleRow(i)}
                    />
                  )}
                  <strong>{row.source}</strong>
                </label>
                {held.has(i) ? (
                  <small>本次不分发，保留在当前窗口的草稿中</small>
                ) : row.reportId ? (
                  <small>
                    <CheckCircle2 size={14} />
                    {problem(row) ||
                      '关联原会话 · ' +
                        state.projects.find((p) => p.id === row.projectId)?.name +
                        ' · ' +
                        row.reportId +
                        ' · ' +
                        (sourceFor(state, row.source)?.session.id ?? '')}
                  </small>
                ) : (
                  <>
                    <small>
                      {/\.md$/i.test(row.source)
                        ? '未登记路径，仅作为文字线索，不读取文件'
                        : '独立会话 · 先分析后确认'}
                    </small>
                    <Dropdown
                      label={'第 ' + (i + 1) + ' 项所属项目'}
                      heading="选择已打开的项目"
                      busy={disabled}
                      value={row.projectId}
                      options={[{ value: '', label: '请选择项目' }, ...projects]}
                      select={(projectId) =>
                        setReview((old) => old.map((r, j) => (i === j ? { ...r, projectId } : r)))
                      }
                    />
                  </>
                )}
              </div>
            ))}
            {!projects.length && (
              <button
                onClick={() => {
                  setReview([])
                  nav.pick()
                }}
              >
                请先打开项目
              </button>
            )}
            {nav.error && <p role="alert">{nav.error}</p>}
          </div>
          <footer className="relay-actions">
            {selectedReports.length > 0 && (
              <button className="bot-read" onClick={() => read(selectedReports)}>
                <FileText size={15} />
                查看原文 · {selectedReports.length}
              </button>
            )}
            {review.length > 1 && (
              <small role="status">
                {held.size ? held.size + ' 项留在草稿' : '未勾选项将留在草稿'}
              </small>
            )}
            <button disabled={disabled} onClick={() => setReview([])}>
              返回编辑
            </button>
            <button
              className="primary"
              disabled={
                blocked || !selected.length || selected.some((r) => !r.projectId || problem(r))
              }
              onClick={sendSelection}
            >
              确认分发 {selected.length} 项
            </button>
          </footer>
        </Dialog>
      )}
      {reading.length > 0 && <BotReports reports={reading} close={() => read([])} />}
    </div>
  )
}
