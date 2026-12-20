import { enterToSend } from '../../components/chat/enterToSend'
import { useFocusMode } from '../../components/shell/preferences'
import { WinBar, link } from '../../components/shell/Windows'
import React, { useState, useRef, useEffect } from 'react'
import type { Batch, Choice, DispatchState, Session as Report, Upload } from './dispatch'
import type { BotView, MenuItem, PreviewDocument, OpenSession, Dispatch } from './relayTypes'
import type { BotProfile, ExampleCard } from './botPreferences'
import {
  HardDrive as RelayDrive,
  Layers as RelayLayers,
  ArrowUp,
  ArrowUpRight,
  ChevronRight,
  FileText,
  History,
  Link2,
  MessageSquare,
  MessageSquarePlus,
  Network,
  Paperclip,
  SquarePen,
  ShieldCheck,
  FolderOpen,
} from 'lucide-react'
import { BotSwitch, TaskChoices, CreateBot, firstSelection } from './BotFlow'
import BotExamples from './BotExamples'
import { projects } from './hostPlan'
import { analyses } from './analysisFixtures'
import {
  seed,
  byId,
  byPath,
  todo,
  readInput,
  route,
  independent,
  rowsOf,
  act,
  titleExample,
  localPrefs,
} from './relayLogic'
import {
  nameOf,
  bodyOf,
  logo,
  avatar,
  Project,
  reviewable,
  stats,
  QuietContext,
  Quiet,
  Menu,
  Modal,
} from './RelayFrame'
import { Download, ReportPicker, Result, Attachment } from './Reports'
import { Session, SessionList, ReviewInbox } from './TaskSession'
import { BotSummary } from './BotSummary'
import { isBotProfile } from './botPreferences'
import { guardrailsEnabled } from '../guardrails/config'
import { workerModels } from './taskTypeConfig'
import { schedule } from './workerPool'
import { managed, scopeForProject } from '../guardrails/catalog'
import { combine, type Scope } from '../guardrails/policy'
import { enterprise, hostModel, assignedRoute } from './guardedRoutes'

// Keep sample preferences separate. Enabling the enterprise fixture does not
// rewrite the user's saved hosts or grant access through a cached selection.
const storageKey = guardrailsEnabled
  ? 'argus.reports.profiles.guarded.v1'
  : 'argus.reports.profiles.v2'
const defaultBot = {
  name: '小汐',
  id: 'default',
  prefs: guardrailsEnabled
    ? {
        ...localPrefs,
        lead: enterprise,
        worker: enterprise,
        leadModel: hostModel(enterprise) ?? '',
      }
    : localPrefs,
}
function initialProfiles(): BotProfile[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (Array.isArray(saved) && saved.length && saved.every(isBotProfile)) {
      if (!guardrailsEnabled) return saved
      const internal = saved.filter(({ prefs }) => {
        const route = assignedRoute({ worker: prefs.lead, model: prefs.leadModel })
        return route.zone === 'internal' && route.available
      })
      if (internal.length) return internal
    }
  } catch {
    /* Keep the offline profile available when storage is disabled. */
  }
  return [defaultBot]
}
const listTitle = (batch: Batch, sessions: Report[]) =>
  batch.note || rowsOf(batch, sessions)[0]?.title || '问题分析'
// Refresh idle selections before a project is confirmed or a slot opens.
// Never reassign active sessions or reports attached by their original path.
function refreshWorkers(state: DispatchState): DispatchState {
  if (state.policy) return state
  const models = workerModels()
  const sessions = state.sessions.map((s) =>
    s.kind !== 'report' &&
    models.has(s.worker) &&
    ['project', 'review', 'queued', 'ready'].includes(s.phase)
      ? { ...s, models: models.get(s.worker) }
      : s,
  )
  return { ...state, sessions }
}
export default function Relay() {
  const quietState = useFocusMode()
  const [data, setData] = useState<DispatchState>(() =>
    seed(guardrailsEnabled ? managed : undefined),
  )
  useEffect(() => {
    const resume = () =>
      setData((previous) =>
        previous.policy || !previous.sessions.some((s) => s.phase === 'queued')
          ? previous
          : {
              ...previous,
              sessions: schedule(previous.sessions, refreshWorkers(previous).sessions),
            },
      )
    window.addEventListener('argus:preferences', resume)
    return () => window.removeEventListener('argus:preferences', resume)
  }, [])
  const { sessions, batches } = data
  const [profiles, saveProfiles] = useState(initialProfiles)
  const [currentId, current] = useState(profiles[0].id)
  const bot = profiles.find((b) => b.id === currentId) ?? profiles[0]
  const [view, page] = useState<BotView>(location.hash === '#session' ? 'session' : 'bot'),
    [active, show] = useState<string | null>(null),
    [focus, see] = useState<string | null>(
      location.hash === '#session'
        ? (sessions.find((s) => s.projectId === projects[0].id)?.sessionId ?? null)
        : null,
    )
  const [text, setText] = useState(''),
    [paths, attach] = useState<string[]>([]),
    [uploads, importFiles] = useState<Upload[]>([])
  const [choice, select] = useState<Choice>(firstSelection)
  const [draftScope, remember] = useState<Scope>()
  // Carry typed text across project changes. Only replacing the entire draft
  // with a fixture or clearing it starts a new provenance record.
  function edit(value: string, sample = false) {
    setText(value)
    if (!data.policy) return
    if (!value.trim() || sample) return remember(undefined)
    const source = scopeForProject(choice.projectId)
    remember((previous) => (previous ? combine(previous, source) : source))
  }
  const [dialog, pop] = useState(location.hash === '#history' ? 'history' : ''),
    [preview, inspect] = useState<PreviewDocument | null>(null),
    [message, note] = useState('')
  const [drag, hover] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null),
    file = useRef<HTMLInputElement>(null),
    scroll = useRef<HTMLDivElement>(null)
  const thread = batches.find((t) => t.id === active)
  const rows: Report[] = thread ? rowsOf(thread, sessions) : []
  const row = focus ? byId(focus, sessions) : undefined
  const history = batches.filter((t) => t.botId === currentId)
  const group = !focus
    ? undefined
    : thread?.ids.includes(focus)
      ? thread
      : history.find((t) => t.ids.includes(focus)) || batches.find((t) => t.ids.includes(focus))
  const pending = sessions
    .filter(todo)
    .sort((a, b) => Number(b.phase === 'project') - Number(a.phase === 'project'))
  const isNew = view === 'new'
  const matched =
    paths.length > 0 &&
    !uploads.length &&
    paths.every((p) => !!byPath(p, sessions)) &&
    !readInput(text).titles.length
  const dispatch: Dispatch = (ids, event) => {
    if (event.type === 'internal') {
      const next = act(data, ids, event)
      if (next !== data) {
        setData(next)
        if (view === 'session') see(next.sessions[next.sessions.length - 1].sessionId)
      }
      return
    }
    setData((old) => {
      if (event.type === 'approve' && (ids.length !== 1 || !reviewable(byId(ids[0], old.sessions))))
        return old
      return act(refreshWorkers(old), ids, event)
    })
  }
  const clear = () => {
    edit('')
    attach([])
    importFiles([])
    note('')
    pop('')
    inspect(null)
  }
  const reset = () => {
    clear()
    page('bot')
    show(null)
    see(null)
    select(firstSelection())
  }
  const open: OpenSession = (s) => {
    see(s.sessionId)
    page('session')
    pop('')
    inspect(null)
    note('')
  }
  const navigate = (k: MenuItem) => {
    if (k === 'new') {
      newOne()
      return
    }
    page(k)
    if (k === 'bot' && view === 'bot' && thread) reset()
    note('')
    pop('')
  }
  const newOne = (id: string | null = null) => {
    reset()
    select({ ...firstSelection(), projectId: id })
    page('new')
  }
  const goBatch = (b: Batch) => {
    if (b.id !== active) {
      reset()
      select(b.choice)
    } else {
      page('bot')
      pop('')
    }
    show(b.id)
    current(b.botId)
  }
  const save = (list: BotProfile[]) => {
    saveProfiles(list)
    try {
      localStorage.setItem(storageKey, JSON.stringify(list))
    } catch {
      note('本机存储不可用，示例仅本次有效。')
    }
  }
  const addPaths = (list: string[], replace = false) => {
    attach((prev) => [
      ...new Set([
        ...prev.filter((p) => !replace || byPath(p, sessions)?.phase !== 'ready'),
        ...list,
      ]),
    ])
    pop('')
    note('')
    if (!text.trim()) edit('请收集这些报告里的修改方案，等我确认后再改。')
  }
  const add: OpenSession = (s) => {
    if (!s.path) return
    if (thread) show(null)
    page('bot')
    see(null)
    select(firstSelection())
    addPaths([s.path])
  }
  function choose(text: string) {
    if (text === localPrefs.cards[0].text) {
      const available = sessions.filter(
        (r): r is Report & { path: string } => r.phase === 'ready' && !!r.path,
      )
      if (available.length) addPaths(available.map((r) => r.path))
      else pop('artifacts')
    } else if (text === localPrefs.cards[1].text) edit(titleExample, true)
    else edit(text)
    requestAnimationFrame(() => input.current?.focus())
  }
  async function read(files: FileList | null) {
    if (!files) return
    const records: Upload[] = [],
      errors: string[] = []
    for (const f of Array.from(files)) {
      if (!/\.(?:md|markdown)$/i.test(f.name)) {
        errors.push(f.name + ' 不是 Markdown 文档。')
        continue
      }
      try {
        const body = await f.text()
        if (!body.trim()) {
          errors.push(f.name + ' 没有内容。')
          continue
        }
        records.push({ body, name: f.name })
      } catch {
        errors.push(f.name + ' 无法读取，请重新选择。')
      }
    }
    if (records.length) {
      importFiles((previous) => [...previous, ...records])
      // A browser File exposes only the basename. Never clear multiple candidate paths.
      const replaced = new Set<string>()
      for (const name of new Set(records.map((f) => f.name))) {
        const candidates = paths.filter((p) => nameOf(p) === name && !byPath(p, sessions))
        if (!candidates.length) continue
        if (candidates.length === 1 && records.filter((f) => f.name === name).length === 1)
          replaced.add(candidates[0])
        else errors.push(name + ' 对应多份文件，请核对已选文件，逐一移除未关联的路径。')
      }
      attach((previous) => previous.filter((p) => !replaced.has(p)))
      if (!text.trim()) edit('请收集这些报告里的修改方案，等我确认后再改。')
    }
    note(errors.join(' '))
  }
  function paste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    if (isNew) return
    const parsed = readInput(e.clipboardData.getData('text/plain'))
    if (!parsed.paths.length) return
    e.preventDefault()
    addPaths(parsed.paths)
    if (parsed.note || parsed.titles.length)
      edit([parsed.note, ...parsed.titles].filter(Boolean).join('\n'))
  }
  const canSubmit = !!text.trim() || (!isNew && (uploads.length > 0 || paths.length > 0))
  function submit() {
    if (!canSubmit) return
    const selected = { ...choice, models: workerModels().get(choice.worker) }
    const disconnected = selected.models?.length === 0
    const unavailable = choice.worker + ' 已断开，请选择其他子 Agent 或在设置中重新接入。'
    if (isNew) {
      if (disconnected) return note(unavailable)
      const next = independent(refreshWorkers(data), text.trim(), selected, draftScope)
      setData(next)
      clear()
      open(next.sessions[next.sessions.length - 1])
      return
    }
    const parsed = readInput(text)
    const documents = [...new Set([...paths, ...parsed.paths])]
    const unknown = documents.filter((p) => !byPath(p, sessions))
    if (unknown.length) {
      attach(documents)
      edit([parsed.note, ...parsed.titles].filter(Boolean).join('\n'))
      note('有 ' + unknown.length + ' 份文档未关联会话。请从本机选择对应文件，或移除路径。')
      return
    }
    if (!documents.length && !uploads.length && !parsed.titles.length) {
      if (/待确认|还需要我确认|等我确认/.test(text)) {
        navigate('inbox')
        edit('')
        return
      }
      if (/进度|汇总|收集|结果|哪些|完成|状态/.test(text)) {
        const list = thread ? rows : sessions.filter((r) => r.submitted)
        note(
          list.length ? '当前共 ' + list.length + ' 项，' + stats(list) + '。' : '还没有派发任务。',
        )
        edit('')
        return
      }
      if (history.length && /同意|确认|继续修改/.test(text)) {
        note('请展开对应方案，核对范围后点「仅允许此项修改」。')
        return
      }
      if (text.trim() && !/[?？]|^(?:https?:|DTS\s*\d|追加\s*\d|\d+$)/i.test(text.trim()))
        parsed.titles = [text.trim()]
      else {
        note('请粘贴本地 Markdown 路径或具体问题标题。此对话不会查询线上问题单。')
        return
      }
      parsed.note = ''
    }
    if (disconnected && (uploads.length || parsed.titles.length)) return note(unavailable)
    const result = route(refreshWorkers(data), {
      paths: documents,
      draftScope,
      uploads,
      titles: parsed.titles,
      note: parsed.note,
      choice: matched ? { ...selected, projectId: null } : selected,
      botId: bot.id,
      host: { worker: bot.prefs.lead, model: bot.prefs.leadModel },
      appendTo: thread?.id,
    })
    if (!result.batch || !result.added.length) {
      note(result.skipped.join(' ') || '当前任务中已有这些会话，未重复派发。')
      return
    }
    setData(result.state)
    show(result.batch.id)
    clear()
    if (thread)
      requestAnimationFrame(() =>
        scroll.current
          ?.querySelector('[data-session="' + result.added[0] + '"]')
          ?.scrollIntoView({ block: 'nearest' }),
      )
  }
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0
  }, [active, view])
  const composer = (
    <div
      className={'bs-composer rl-compose' + (drag ? ' rl-drop' : '')}
      onDragOver={(e) => {
        if (!isNew) {
          e.preventDefault()
          hover(true)
        }
      }}
      onDragLeave={() => hover(false)}
      onDrop={(e) => {
        e.preventDefault()
        hover(false)
        if (!isNew) read(e.dataTransfer.files)
      }}
    >
      <textarea
        onKeyDown={(event) => enterToSend(event, submit)}
        rows={2}
        value={text}
        aria-label="任务输入"
        ref={input}
        onChange={(e) => {
          edit(e.target.value)
          note('')
        }}
        onPaste={paste}
        placeholder={
          isNew
            ? '输入要分析的问题标题…'
            : thread
              ? '追加报告或问题标题，也可以询问进度…'
              : '粘贴本地 .md 路径，或输入问题标题，每行一项…'
        }
      />
      {(paths.length > 0 || uploads.length > 0) && (
        <div className="rl-attachments">
          {paths.map((p) => (
            <Attachment
              key={p}
              path={p}
              row={byPath(p, sessions)}
              drop={() => {
                attach(paths.filter((path) => path !== p))
                note('')
              }}
            />
          ))}
          {uploads.map((f, i) => (
            <Attachment
              key={i}
              file
              path={f.name}
              drop={() => importFiles(uploads.filter((_, k) => k !== i))}
            />
          ))}
        </div>
      )}
      {message && <p role="status">{message}</p>}
      <div className="bs-controls">
        {!isNew && (
          <>
            <input
              type="file"
              hidden
              ref={file}
              multiple
              accept=".md,.markdown,text/markdown"
              onChange={(e) => {
                read(e.target.files)
                e.target.value = ''
              }}
            />
            <button
              className="rl-clip"
              aria-label="选择本地 Markdown 文件"
              title="选择本地 Markdown 文件"
              onClick={() => file.current?.click()}
            >
              <Paperclip size={18} />
            </button>
            <i />
          </>
        )}
        {matched ? (
          <span className="rl-preserve">
            <Link2 size={15} />
            沿用原会话的项目和 Agent
          </span>
        ) : (
          <TaskChoices value={choice} change={select} />
        )}
        <div className="push" />
        {!isNew && (
          <button className="rl-from" onClick={() => pop('artifacts')}>
            <FolderOpen size={16} />
            从会话添加
          </button>
        )}
        <button aria-label="发送" className="bs-send" onClick={submit} disabled={!canSubmit}>
          <ArrowUp size={19} />
        </button>
      </div>
    </div>
  )
  const app = (
    <>
      <div className="topbar bs-top">
        {isNew ? (
          <>
            <SquarePen size={16} />
            <strong>新建独立会话</strong>
          </>
        ) : (
          <>
            <BotSwitch
              profiles={profiles}
              current={bot}
              switchTo={(id: string) => {
                reset()
                current(id)
              }}
              create={() => page('create')}
            />
            <i />
            <span className="qb-host">
              宿主{logo(bot.prefs.lead, 16)}
              <b>{bot.prefs.lead}</b>
            </span>
          </>
        )}
        {guardrailsEnabled && (
          <button
            className="rl-guard-link"
            title="查看安全护栏演示"
            onClick={() => link('guardrails.html#bot')}
          >
            <ShieldCheck size={15} />
            {isNew ? '安全护栏' : '主控仅内部'}
          </button>
        )}
        <div className="push" />
        <Quiet />
        {!isNew && (
          <>
            <i />
            <button className="bs-history" onClick={() => pop('history')}>
              <History size={16} />
              历史任务
            </button>
          </>
        )}
        {thread && (
          <button className="bs-new" onClick={reset}>
            <MessageSquarePlus size={16} />
            新对话
          </button>
        )}
      </div>
      {!thread || isNew ? (
        <div className="bs-start rl-start">
          <div className="bs-inner">
            <div className="bs-greeting">
              {isNew ? (
                <span className="rl-big-doc">
                  <FileText size={34} />
                </span>
              ) : (
                <div className="bs-hero">
                  {avatar(102)}
                  <i />
                  <b />
                  <em />
                </div>
              )}
              <h1>{isNew ? '先分析一个问题' : '你好，Alex'}</h1>
              <p>
                {isNew
                  ? '分析完成后可把本地报告交给 Bot。'
                  : '发来本地报告或问题标题，我来分发任务、收集结果。'}
              </p>
            </div>
            {composer}
            {isNew ? (
              <div className="rl-hints">
                {analyses.slice(3).map((r) => (
                  <button
                    key={r.id}
                    onClick={() => {
                      edit(r.title, true)
                      select({ ...choice, projectId: r.projectId })
                    }}
                  >
                    <MessageSquare size={15} />
                    {r.title}
                    <ArrowUpRight size={14} />
                  </button>
                ))}
              </div>
            ) : (
              <BotExamples
                key={bot.id}
                cards={bot.prefs.cards}
                choose={choose}
                save={(cards: ExampleCard[]) =>
                  save(
                    profiles.map((b) =>
                      b.id === bot.id ? { ...b, prefs: { ...b.prefs, cards } } : b,
                    ),
                  )
                }
              />
            )}
          </div>
        </div>
      ) : (
        <div className="bs-live">
          <div className="bs-scroll rl-scroll" ref={scroll}>
            <div className="bs-convo">
              <BotSummary
                key={thread.id}
                thread={thread}
                rows={rows}
                botName={bot.name}
                open={open}
                preview={inspect}
                dispatch={dispatch}
              />
            </div>
          </div>
          <div className="bs-follow">{composer}</div>
        </div>
      )}
    </>
  )
  return (
    <QuietContext.Provider value={quietState}>
      <div className="desk rl-desktop">
        <div className="app">
          <WinBar
            group={
              view === 'session' ? projects.find((p) => p.id === row?.projectId)?.name : '我的 Bot'
            }
            project={
              view === 'session' ? projects.find((p) => p.id === row?.projectId)?.icon : undefined
            }
            page={
              {
                bot: '小汐',
                session: '独立会话',
                new: '新建会话',
                search: '搜索',
                inbox: '待处理',
                create: '创建 Bot',
              }[view] || '小汐'
            }
          />
          <Menu {...{ view, sessions, focus, open, newOne }} nav={navigate} />
          <div className="workspace">
            {view === 'session' && row ? (
              <Session
                key={row.sessionId}
                row={row}
                dispatch={(event) => dispatch([row.sessionId], event)}
                goBack={() => (group ? goBatch(group) : page('bot'))}
                add={add}
                preview={inspect}
                group={group}
                botName={profiles.find((p) => p.id === group?.botId)?.name || bot.name}
              />
            ) : view === 'inbox' ? (
              <ReviewInbox
                inbox={pending}
                closed={sessions.filter((t) => t.submitted && ['fix', 'done'].includes(t.phase))}
                back={() => page('bot')}
                open={open}
                dispatch={dispatch}
                preview={inspect}
              />
            ) : view === 'search' ? (
              <SessionList
                heading={view === 'search' ? '搜索会话' : '待处理'}
                rows={view === 'search' ? sessions : pending}
                open={open}
                back={() => page('bot')}
                search={view === 'search'}
              />
            ) : view === 'create' ? (
              <CreateBot
                profiles={profiles}
                defaults={defaultBot.prefs}
                cancel={() => page('bot')}
                create={(p: BotProfile) => {
                  save([...profiles, p])
                  current(p.id)
                  reset()
                }}
              />
            ) : (
              app
            )}
          </div>
          {dialog === 'artifacts' && (
            <ReportPicker
              sessions={sessions}
              chosen={paths}
              close={() => pop('')}
              preview={inspect}
              select={(list) => addPaths(list, true)}
            />
          )}
          {dialog === 'history' && (
            <Modal title="历史任务" close={() => pop('')}>
              <div className="rl-modal-content">
                {!history.length ? (
                  <p>尚未派发任务。</p>
                ) : (
                  history.map((b) => (
                    <button className="rl-history" key={b.id} onClick={() => goBatch(b)}>
                      <Network size={17} />
                      <div>
                        <b>{listTitle(b, sessions)}</b>
                        <small>{stats(rowsOf(b, sessions))}</small>
                      </div>
                      <ChevronRight size={15} />
                    </button>
                  ))
                )}
              </div>
              {
                <footer className="rl-launchers">
                  <span>体验其他场景</span>
                  <div className="push" />
                  <a href="./argus-focus.html#overview" target="_blank" rel="noopener">
                    <RelayLayers size={16} />
                    后台任务
                    <ArrowUpRight size={13} />
                  </a>
                  <a href="./argus-space.html" target="_blank" rel="noopener">
                    <RelayDrive size={16} />
                    回收空间
                    <ArrowUpRight size={13} />
                  </a>
                </footer>
              }
            </Modal>
          )}
          {preview && (
            <Modal title={nameOf(preview.path)} close={() => inspect(null)}>
              <div className="rl-modal-content">
                <pre>{bodyOf(preview)}</pre>
              </div>
              <footer>
                <span>本地 Markdown</span>
                <div className="push" />
                <Download row={preview} />
                <button className="primary" onClick={() => inspect(null)}>
                  完成
                </button>
              </footer>
            </Modal>
          )}
        </div>
      </div>
    </QuietContext.Provider>
  )
}

export { QuietContext, Quiet, Menu, BotSummary, Project, Result, Modal, logo, defaultBot, stats }
