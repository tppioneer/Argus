import { Speaker, ToolTrace } from './MessageParts.js'
import { History, Files } from 'lucide-react'
import { DispatchSummary, legacyCard } from './DispatchSummary.js'
import { LiveSettings } from './LiveSettings.js'
import { LiveReply, CodePreview, type CodePage } from './LiveReply.js'
import { ArchiveSpace } from './ArchiveSpace.js'
import { LiveWheel } from './LiveWheel.js'
import { programNames, AgentHistory, type AgentSettings } from './AgentHistory.js'
import { host } from '../client/projectBots.js'
import { LiveModels, type Pool } from './LiveModels.js'
import { ProjectBots } from './ProjectBots.js'
import { ExecutionHistory } from './ExecutionHistory.js'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  FilePenLine,
  ListPlus,
  Monitor,
  Plug,
  ShieldCheck,
  Square,
  X,
  Zap,
} from 'lucide-react'
import { livePort, type LiveSession, type Intent } from '../client/live.js'
import { DesktopFrame, type Controls } from './Controls.js'
import { AgentIcon } from './Agent.js'

import { usable, useInstallation } from '../client/capabilities.js'
import { SearchCatalog, ManageProjects, SessionActions } from './LiveCatalog.js'
import { enterToSend } from './enterToSend.js'
import { Dropdown } from './Dropdown.js'
import { ProjectIcon, Welcome } from './Workspace.js'
import { LiveProjectPage } from './LiveProjectPage.js'
import { LiveProjects } from './LiveProjects.js'
import { DraftHeader } from './Workspace.js'
import { AllocationSummary } from './Allocation.js'
import { Dialog as PreviewDialog } from './Controls.js'
import type { Preferences } from '../contracts/local.js'
import { resolveDecision, type LiveDecision } from '../client/live.js'
import { AnswerReceipt, LiveDecisionCard, DecisionInbox, type Choices } from './LiveDecision.js'

import { ChangeApproval, ChangeReview, EditFile } from './LiveChange.js'
import './live.css'
import './scrollbars.css'

const label: Record<string, string> = {
  delivering: '交付中',
  testing: '运行测试',
  review: '等待确认',
  applying: '写入中',
  connecting: '正在连接',
  offline: '本地历史',
  ready: '已连接',
  starting: '正在发送',
  running: '运行中',
  stopping: '正在停止',
  recorded: '已记录',
  sending: '发送中',
  accepted: '已受理',
  streaming: '正在回复',
  partial: '部分输出',
  unknown: '待核实',
  reviewed: '已人工核对',
  prepared: '待发送',
  unsent: '未发送',
  rejected: '未受理',
}
function busyItem(s?: LiveSession) {
  return !!s?.Messages?.some((m) => ['unknown', 'sending', 'accepted'].includes(m.State))
}
type Position = {
  start: number
  end: number
  direction: 'forward' | 'backward' | 'none'
  top: number
  scroll: number
  follow: boolean
}
export function liveMemory() {
  return {
    project: '',
    session: '',
    drafts: new Map<string, string>(),
    choices: {} as Choices,
    paths: {} as Record<string, string>,
    notes: {} as Record<string, string>,
    positions: new Map<string, Position>(),
  }
}
type Theme = Preferences['theme']
type Props = {
  controls: Controls
  memory: ReturnType<typeof liveMemory>
  leave: () => void
  theme: Theme
  setTheme: (t: Theme) => void
}
export function LiveWorkspace({ controls, memory, leave, theme, setTheme }: Props) {
  const { drafts } = memory
  const [data, update] = useState<Awaited<ReturnType<typeof livePort.snapshot>>>()
  const [id, select] = useState(memory.session)
  const [projectID, selectProject] = useState(memory.project)
  const [rules, updateRules] = useState<
    { Title: string; Directory: string; Decisions: LiveDecision[] }[]
  >([])
  const [epoch, bump] = useState(0)
  useEffect(() => {
    let closed = false,
      timer = 0
    const read = async () => {
      try {
        const items = await host<typeof rules>('BotDecisions')
        if (!closed) updateRules(items)
      } catch {
        if (!closed) report('业务决定读取失败')
      }
      if (!closed) timer = window.setTimeout(read, 1200)
    }
    void read()
    return () => {
      closed = true
      clearTimeout(timer)
    }
  }, [epoch])

  const [dialog, open] = useState<
    'profile' | 'space' | 'search' | 'settings' | 'projects' | 'inbox' | 'edit' | 'records' | ''
  >('')
  const [pool, updatePool] = useState<Pool>({ Models: [], Loads: {}, Recent: [] })
  const [preview, showPreview] = useState(false)
  const [isolated, isolate] = useState(false)
  const [model, chooseModel] = useState('auto')
  useEffect(() => {
    let active = true
    host<Pool>('ModelPool')
      .then((p) => {
        if (active) updatePool(p)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [dialog, id, preview, data?.Seq])
  const [botPage, navigateBot] = useState<{ project?: string; name?: string }>({})
  const [catalog, showCatalog] = useState(false)
  const [listing] = useState(() => ({
    queries: new Map<string, string>(),
    positions: new Map<string, number>(),
  }))
  function overview(pid: string) {
    pick(pid)
    showCatalog(true)
  }
  const [bots, showBots] = useState(false)
  const [collapsed, collapse] = useState(false)
  const key = projectID + '/' + id
  const [busy, lock] = useState(false)
  const [error, report] = useState('')
  const [failure, fail] = useState(false)
  const [text, edit] = useState(drafts.get(key) ?? '')
  const input = useRef<HTMLTextAreaElement>(null)
  const reader = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const sending = useRef(false)
  useEffect(() => livePort.subscribe(update, () => fail(true)), [])
  const sessions = data?.Sessions ?? []
  const session = sessions.find((s) => s.ID === id)
  const projects = data?.Projects ?? []
  const project = projects.find((p) => p.ID === projectID)
  const local = projects.find((p) => p.Directory === data?.Directory)
  const offline = session?.State === 'offline'
  const [preferred] = useState<string[]>(() =>
    JSON.parse(localStorage.getItem('argus-agents') || '[]'),
  )
  const [selected, setAgent] = useState(preferred[0] || 'codex')
  const [preferences, setPreferences] = useState<AgentSettings>({
    OpenModel: '',
    Scope: 'current',
    Index: false,
  })
  useEffect(() => {
    host<AgentSettings>('Preferences')
      .then((p) => {
        setPreferences(p)
        if (p.DefaultAgent) setAgent(p.DefaultAgent)
      })
      .catch(() => report('接入偏好读取失败'))
  }, [])
  const agentId = session ? session.Installation?.Agent || 'codex' : selected
  const isOpen = agentId !== 'codex'
  const agentLabel = programNames[agentId] || agentId
  // Settings and new sessions discover current installations. Existing sessions
  // always use a separate probe bound to the executable of the original thread.
  const codex = useInstallation(
    'codex',
    '',
    bots || (!session && !isOpen) || dialog === 'settings' || dialog === 'profile',
  )
  const openCode = useInstallation(
    'opencode',
    '',
    (!session && agentId === 'opencode') || dialog === 'settings' || dialog === 'profile',
  )
  const native = useInstallation(
    agentId,
    session?.Program,
    session
      ? offline
      : isOpen && agentId !== 'opencode' && dialog !== 'settings' && dialog !== 'profile',
  )
  const probe = session ? native : !isOpen ? codex : agentId === 'opencode' ? openCode : native
  const installation = session && !offline ? session.Installation : probe.info
  const codexChoices = [
    ...new Set([
      ...pool.Models,
      ...(codex.info?.Models ?? []),
      ...Object.keys(preferences.Products?.codex?.Extra || {}),
    ]),
  ].filter((m) => !preferences.Products?.codex?.Disabled?.includes(m))
  const program = session?.Program || installation?.Path || ''
  const features = installation?.Features
  const canResume =
    !session?.Archived &&
    !session?.Imported &&
    project?.Available &&
    !!features?.Resume &&
    !probe.loading &&
    !!installation?.Version
  const unavailable =
    offline && !session?.Archived && !session?.Imported && !probe.loading && !canResume
      ? probe.error || installation?.Reason || '当前安装无法恢复原线程，本地历史仍可查看。'
      : ''
  const directory = session?.Directory || project?.Directory || ''
  const state = session?.State ?? ''
  const queue = session?.Queue ?? []
  const active = state === 'running'
  const queueing = (active && !!features?.Queue) || state === 'starting' || queue.length > 0
  const unconfirmed = busyItem(session)
  const ready = state === 'ready'
  const [paths, modify] = useState(memory.paths)
  const [notes, setNotes] = useState(memory.notes)
  const [side, inspect] = useState('')
  const [wide, enlarge] = useState(false)
  const [viewed, mark] = useState(new Set<string>())
  const change = session?.Changes?.at(-1)
  const [code, readCode] = useState<CodePage>()
  const latest = useRef(id)
  latest.current = id
  function visit(path: string) {
    host<CodePage>('OpenReference', id, path)
      .then((page) => {
        if (!page.External && latest.current === id) {
          readCode(page)
          enlarge(false)
        }
      })
      .catch((e) => report(String(e)))
  }
  const reviewing = session?.Changes?.find((x) => x.CommandID === side)
  const [readChoices, setRead] = useState<Record<string, boolean>>({})
  const proposal = id && ready && !queueing && features?.Propose && !features.StructuredEdit
  const canEdit =
    (features?.StructuredEdit && (!id || (ready && !queueing))) ||
    (proposal && (!readChoices[key] || !!session?.TaskID))
  const canRead =
    !canEdit && features?.ProjectRead && !session?.TaskID && (!id || (ready && !queueing))
  const fileAction = canRead ? '查阅文件' : '修改文件'
  const path = canEdit || canRead ? (paths[key] ?? '') : ''
  const planning = change?.State === 'planning' && change.ExecutionID === session?.ExecutionID
  const canSend =
    !busy &&
    !!project?.Available &&
    !failure &&
    !!text.trim() &&
    (id
      ? !!session && !offline && (queueing || (ready && !unconfirmed))
      : !!program && !!directory && !probe.loading && !!features?.Text && !!features.ReadOnly)
  const pending = session?.Decisions?.find((d) => d.State === 'pending')
  const [choices, choose] = useState(memory.choices)
  const [timing, setTiming] = useState(() => localStorage.getItem('argus-focus') ?? 'gap')
  const requests = [
    ...rules.flatMap((r) => r.Decisions),
    ...sessions.flatMap((s) =>
      (s.Decisions ?? []).filter((d) => d.State === 'pending' && s.ID !== id),
    ),
  ]
  const signature = requests
    .map((d) => d.ID)
    .sort()
    .join('/')
  const waitingCount = requests.reduce(
    (n, d) => n + (d.Kind === 'project' ? (d.Questions[0]?.Options?.length ?? 1) : 1),
    0,
  )
  const [atGap, notice] = useState('')
  const [dismissed, hideNotice] = useState('')
  const lastRunning = useRef('')
  const blocked =
    requests.length > 0 &&
    !sessions.some((s) => s.ExecutionID && !(s.Decisions ?? []).some((d) => d.State === 'pending'))
  useEffect(() => {
    if (lastRunning.current === id && id && ready) notice(signature)
    lastRunning.current = active ? id : ''
  }, [ready, active, id, signature])
  const remind =
    signature && dismissed !== signature && (timing === 'always' || atGap === signature || blocked)
  function back() {
    hideNotice(signature)
    open('')
    requestAnimationFrame(() => {
      const el = input.current,
        pos = memory.positions.get(key)
      if (el && pos) {
        el.focus({ preventScroll: true })
        el.setSelectionRange(pos.start, pos.end, pos.direction)
        el.scrollTop = pos.top
        if (reader.current && !pos.follow) reader.current.scrollTop = pos.scroll
      }
    })
  }
  async function answer(d: LiveDecision, answers: Record<string, string>) {
    if (sending.current || failure) return
    sending.current = true
    lock(true)
    report('')
    try {
      await resolveDecision(d, answers)
      if (d.Kind === 'business' || d.Kind === 'project') {
        updateRules((prev) => prev.filter((x) => x.Decisions[0]?.ID !== d.ID))
        bump((n) => n + 1)
      }
      if (dialog === 'inbox') back()
      else input.current?.focus({ preventScroll: true })
    } catch (e) {
      showPreview(false)
      isolate(false)
      report(e instanceof Error ? e.message : '请核对此次决定的送达状态')
    } finally {
      lock(false)
      sending.current = false
    }
  }
  function renderDecision(d: LiveDecision, later?: () => void) {
    if (d.Kind === 'plan' || d.Kind === 'command') {
      const owner = sessions.find((x) => x.ID === d.SessionID)
      const review = owner?.Changes?.find(
        (x) => x.ExecutionID === d.ExecutionID && x.Turn === d.Turn,
      )
      if (!owner || !review) return null
      return (
        <ChangeApproval
          key={d.ID}
          owner={owner}
          seen={viewed.has(review.CommandID)}
          markRead={() => mark((prev) => new Set(prev).add(review.CommandID))}
          review={review}
          command={d.Kind === 'command'}
          note={notes[d.ID] ?? ''}
          edit={(text) => {
            const n = { ...notes, [d.ID]: text }
            memory.notes = n
            setNotes(n)
          }}
          preview={() => {
            if (later) pick(owner.ProjectID, owner.ID)
            inspect(review.CommandID)
          }}
          later={later}
          busy={busy || failure}
          submit={(action, text = '', test = '') => {
            if (action === 'revise') inspect('')
            void answer(d, { action, text, test })
          }}
        />
      )
    }
    const value = choices[d.ID] ?? {}
    return (
      <LiveDecisionCard
        key={d.ID}
        d={d}
        value={value}
        edit={(key, c) => {
          const next = { ...choices, [d.ID]: { ...value, [key]: c } }
          memory.choices = next
          choose(next)
        }}
        submit={answer}
        busy={busy || failure}
        later={later}
      />
    )
  }
  const canGuide =
    !planning &&
    !pending?.Blocking &&
    !!features?.Steer &&
    !busy &&
    active &&
    !unconfirmed &&
    !failure
  const messages = session?.Messages ?? []
  const connected =
    !!features?.Text &&
    !!features?.ReadOnly &&
    (!!id || !preferences.Products?.[agentId.replace('-acp', '')]?.Disconnected)
  const showing = !!data && !!(project || id)
  function save() {
    const el = input.current
    if (!el) return
    memory.positions.set(key, {
      start: el.selectionStart,
      end: el.selectionEnd,
      direction: el.selectionDirection,
      top: el.scrollTop,
      scroll: reader.current?.scrollTop ?? 0,
      follow: follow.current,
    })
  }
  useLayoutEffect(() => {
    if (!showing || bots || preview) return
    const pos = memory.positions.get(key)
    follow.current = pos?.follow ?? true
    if (reader.current)
      reader.current.scrollTop = pos && !pos.follow ? pos.scroll : reader.current.scrollHeight
    const el = input.current
    if (!el) return
    el.focus({ preventScroll: true })
    el.setSelectionRange(pos?.start ?? el.value.length, pos?.end ?? el.value.length, pos?.direction)
    el.scrollTop = pos?.top ?? 0
  }, [key, showing, memory, bots, catalog, preview])
  useLayoutEffect(() => {
    const node = reader.current
    if (node && follow.current) node.scrollTop = node.scrollHeight
  }, [data, id])
  useLayoutEffect(() => {
    const el = input.current
    if (el) {
      const minimum = id ? 38 : 68
      el.style.height = minimum + 'px'
      el.style.height = Math.min(105, Math.max(minimum, el.scrollHeight)) + 'px'
    }
  }, [text, key, showing, catalog])
  function pick(pid: string, sid = '') {
    showCatalog(false)
    if (sending.current) return
    save()
    isolate(false)
    open('')
    inspect('')
    enlarge(false)
    showBots(false)
    readCode(undefined)
    memory.project = pid
    memory.session = sid
    selectProject(pid)
    select(sid)
    edit(drafts.get(pid + '/' + sid) ?? '')
    report('')
    if (pid === projectID && sid === id) input.current?.focus()
  }
  const manage = () => open('projects')
  const settings = () => open('settings')
  async function submit(action: Intent, target = '') {
    if (sending.current || failure) return
    const include = ['new', 'send', 'enqueue', 'steer'].includes(action)
    if (include && (!text.trim() || (action !== 'steer' && !canSend))) return
    sending.current = true
    lock(true)
    report('')
    try {
      const next = await livePort.dispatch({
        ID: crypto.randomUUID(),
        ProjectID: projectID,
        Isolated: action === 'new' && canIsolate && isolated,
        Agent: agentId,
        Model: action === 'new' ? model : '',
        Action: action,
        ReadPath: canRead && (action === 'new' || action === 'send') ? path : '',
        EditPath: canEdit && (action === 'new' || action === 'send') ? path : '',
        Session: id,
        Text: include ? text : '',
        Target: target,
        Turn: session?.Turn ?? '',
        Program: program,
        Directory: directory,
      })
      showPreview(false)
      isolate(false)
      if (include) {
        drafts.delete(key)
        memory.paths = { ...paths, [key]: '' }
        modify(memory.paths)
        memory.positions.delete(key)
        edit('')
        follow.current = true
      }
      if (action === 'new') {
        memory.session = next
        select(next)
      }
    } catch (e) {
      showPreview(false)
      isolate(false)
      report(e instanceof Error ? e.message : '操作未确认，请先核对会话状态')
    } finally {
      lock(false)
      sending.current = false
      requestAnimationFrame(() => input.current?.focus())
    }
  }
  const automatic = !id && !isOpen && model === 'auto' && !!pool.Models.length
  const canIsolate = !id && !isOpen && !!project?.Branch && !!features?.StructuredEdit
  const rotated = pool.Models.map(
    (_, i) => pool.Models[((pool.Cursor ?? 0) + i) % pool.Models.length]!,
  )
  const predicted =
    (automatic
      ? rotated.sort((a, b) => (pool.Loads[a] ?? 0) - (pool.Loads[b] ?? 0))[0]
      : model !== 'auto'
        ? model
        : '') || '本机默认模型'
  const send = () => {
    if (!id && (automatic || canIsolate) && canSend && text.trim()) {
      save()
      showPreview(true)
      return
    }
    void submit(!id ? 'new' : queueing ? 'enqueue' : 'send')
  }
  async function folder() {
    lock(true)
    try {
      const chosen = await livePort.choose()
      if (chosen) {
        const fresh = await livePort.snapshot()
        update(fresh)
        const target = fresh.Projects.find((p) => p.Directory === chosen && p.Available)
        if (target) pick(target.ID)
      }
    } catch {
      report('未能打开目录，请重新选择本地可信项目')
    } finally {
      lock(false)
    }
  }
  return (
    <DesktopFrame
      minimize={false}
      reminder={timing === 'always'}
      setReminder={(v) => {
        const when = v ? 'always' : 'gap'
        localStorage.setItem('argus-focus', when)
        setTiming(when)
      }}
      controls={controls}
      collapsed={collapsed}
      busy={busy}
      page={
        dialog === 'space'
          ? '回收空间'
          : dialog === 'inbox'
            ? '待处理'
            : bots
              ? botPage.name
                ? '我的 Bot › ' + botPage.name
                : '我的 Bot'
              : catalog
                ? '项目会话'
                : (session?.Title ?? (project ? '新建会话' : '打开项目'))
      }
      project={bots ? botPage.project : project?.Name}
      toggle={() => collapse(!collapsed)}
      pick={manage}
      overview={() => (project ? overview(project.ID) : manage())}
      setup={false}
      switchMode={() => {
        save()
        leave()
      }}
      live
    >
      <div className="body">
        {!collapsed && (
          <LiveProjects
            section={dialog === 'inbox' ? 'inbox' : dialog === 'space' ? 'archive' : undefined}
            overview={overview}
            catalog={catalog}
            botPage={bots}
            search={() => open('search')}
            pendingProjects={rules.map((r) => r.Directory)}
            profile={() => open('profile')}
            displayName={preferences.DisplayName || '本地用户'}
            space={() => open('space')}
            rules={rules.length}
            bots={() => {
              open('')
              save()
              inspect('')
              readCode(undefined)
              showCatalog(false)
              showBots(true)
            }}
            inbox={() => {
              save()
              open('inbox')
            }}
            projects={projects}
            sessions={sessions}
            project={project}
            active={id}
            busy={busy}
            pick={pick}
            manage={manage}
            settings={settings}
            folder={folder}
          />
        )}
        {dialog === 'inbox' && (
          <DecisionInbox
            list={[...rules, ...sessions]}
            close={back}
            render={renderDecision}
            error={error}
            busy={busy}
            pick={pick}
            origin={bots ? '我的 Bot' : session?.Title || '工作台'}
            sessions={sessions}
          />
        )}
        {dialog === 'space' && (
          <ArchiveSpace sessions={sessions} pickSession={pick} close={() => open('')} />
        )}{' '}
        <ProjectBots
          displayName={preferences.DisplayName || '本地用户'}
          navigate={navigateBot}
          space={() => open('space')}
          renderDecision={renderDecision}
          rules={rules.flatMap((r) => r.Decisions)}
          visible={bots}
          projects={projects}
          initial={projectID}
          programs={codex.list.filter(usable).map((i) => i.Path)}
          sessions={sessions}
          pick={pick}
          folder={folder}
        />
        {!bots &&
          (catalog && project ? (
            <main>
              <div className="work-content">
                <LiveProjectPage
                  key={project.ID}
                  {...listing}
                  busy={busy}
                  project={project}
                  sessions={sessions}
                  pick={pick}
                  rename={manage}
                  index={preferences.Index}
                />
              </div>
            </main>
          ) : !showing ? (
            <main>
              <div className="work-content">
                {(error || failure) && (
                  <p role="alert">{error || '无法读取真实会话，请重启 Argus。'}</p>
                )}
                {data && (
                  <Welcome
                    agentId={selected}
                    agentLabel={agentLabel}
                    count={preferred.length}
                    connected={connected}
                    agent={settings}
                    pick={folder}
                    local={() => local && pick(local.ID)}
                  />
                )}
              </div>
            </main>
          ) : (
            <main className={'conversation ' + (!id ? 'live-draft' : '')}>
              {session && !code && !reviewing && (
                <LiveWheel
                  sessions={sessions}
                  key={session.ID}
                  session={session}
                  settings={settings}
                  pick={(sid) => pick(projectID, sid)}
                />
              )}
              {id && (
                <div className="live-bar">
                  {session && (
                    <SessionActions key={session.ID} s={session} projects={projects} busy={busy} />
                  )}
                  <small title={session?.Workspace || directory}>
                    {project?.Name ?? '本地历史'}
                    {session?.TaskBranch &&
                      ' · ' +
                        session.TaskBranch +
                        (session.Workspace ? ' · ' + session.Workspace : ' · 批准后创建')}
                  </small>
                  <span>
                    {pending?.Blocking ? '等待答复' : state === 'ready' ? '' : label[state]}
                  </span>
                  <button
                    className="guide icon-action"
                    title="执行记录"
                    aria-label="执行记录"
                    onClick={() => open('records')}
                  >
                    <History size={16} />
                  </button>
                  {change?.After && (
                    <button
                      className="guide icon-action"
                      title="文件变更"
                      aria-label="文件变更"
                      onClick={() => inspect(change.CommandID)}
                    >
                      <Files size={16} />
                    </button>
                  )}
                  {session?.Archived && (
                    <button
                      className="guide"
                      disabled={session.Cleaned}
                      onClick={() =>
                        host('RestoreArchive', session.ID).catch((e) => report(String(e)))
                      }
                    >
                      {session.Cleaned ? '已清理 · 只读' : '恢复归档'}
                    </button>
                  )}
                  {(ready || (offline && canResume)) && (
                    <button
                      className="guide"
                      disabled={busy || failure}
                      onClick={() => submit(offline ? 'resume' : 'close')}
                    >
                      <Plug size={14} />
                      {offline ? '恢复连接' : '断开连接'}
                    </button>
                  )}
                </div>
              )}
              {id && (
                <div
                  className="live-reader"
                  ref={reader}
                  onScroll={(e) => {
                    const el = e.currentTarget
                    follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 70
                  }}
                >
                  <div className="live-stream">
                    {messages.map((m, index) => {
                      const assignment =
                        m.Assignment ??
                        (index === 0 && session?.TaskID && m.Role === 'user'
                          ? legacyCard(m.Text)
                          : undefined)
                      if (assignment)
                        return <DispatchSummary key={m.ID} card={assignment} text={m.Text} />
                      return m.Role === 'answer' ? (
                        <AnswerReceipt
                          key={m.ID}
                          d={session!.Decisions!.find((d) => d.ID === m.ID)!}
                        />
                      ) : (
                        <section key={m.ID} data-role={m.Role}>
                          {m.Role === 'assistant' ? (
                            <Speaker id={agentId} name={agentLabel} model={session?.Model || ''} />
                          ) : m.Role === 'result' ? (
                            <div>执行结果</div>
                          ) : null}
                          {m.Role === 'tool' ? (
                            <ToolTrace text={m.Text} />
                          ) : m.Role === 'user' || m.Role === 'guide' ? (
                            <p className="user-message">
                              {m.Role === 'guide' && (
                                <small>
                                  <Zap size={14} />
                                  立即引导
                                </small>
                              )}
                              {m.Text}
                              {m.State !== 'recorded' && label[m.State] && (
                                <small>{label[m.State]}</small>
                              )}
                            </p>
                          ) : m.Role === 'assistant' &&
                            !(planning && m.ExecutionID === change.ExecutionID) ? (
                            <LiveReply text={m.Text} visit={visit} />
                          ) : (
                            <p>{planning && m.Role === 'assistant' ? '正在准备方案…' : m.Text}</p>
                          )}
                          {m.Role === 'assistant' &&
                            session?.Changes?.filter((x) => x.After && x.Turn === m.Turn).map(
                              (x) => (
                                <button
                                  key={x.CommandID}
                                  className="guide"
                                  onClick={() => inspect(x.CommandID)}
                                >
                                  {x.Path} · v{x.Version} · 查看差异
                                </button>
                              ),
                            )}
                          {m.State === 'unknown' && ready && (
                            <button
                              className="guide"
                              disabled={busy}
                              onClick={() => submit('review', m.ID)}
                            >
                              已核对，不重发
                            </button>
                          )}
                        </section>
                      )
                    })}
                  </div>
                </div>
              )}
              <div className={id ? 'write-space' : 'draft'}>
                {!id && (
                  <>
                    <DraftHeader branch={project?.Branch}>
                      {' '}
                      <Dropdown
                        label="当前项目"
                        heading="本地项目"
                        value={projectID}
                        options={projects
                          .filter((p) => p.Available)
                          .map((p) => ({
                            value: p.ID,
                            label: p.Name,
                            description: p.Directory,
                            icon: <ProjectIcon id={p.Icon || 'orbit'} />,
                          }))}
                        select={pick}
                        busy={busy}
                        placement="below"
                      />
                    </DraftHeader>{' '}
                  </>
                )}
                {(error || failure || session?.Notice || unavailable) && (
                  <div role="status" className="live-alert">
                    {failure
                      ? '无法读取真实会话，请重启 Argus。'
                      : error || unavailable || session?.Notice}
                  </div>
                )}
                {queue.length > 0 && (
                  <section className="queued">
                    <header>
                      <ListPlus size={15} />
                      {session?.Paused ? '队列已暂停' : '已排队'} · {queue.length}
                      {ready && (
                        <button disabled={busy || unconfirmed} onClick={() => submit('continue')}>
                          继续队列
                        </button>
                      )}
                    </header>
                    <div>
                      {queue.map((q) => (
                        <div key={q.ID}>
                          <span>{q.Text}</span>
                          {active && features?.Steer && (
                            <button
                              disabled={!canGuide || q.State !== 'queued'}
                              onClick={() => submit('promote', q.ID)}
                            >
                              立即引导
                            </button>
                          )}
                          <button
                            aria-label="移除排队消息"
                            disabled={busy || q.State !== 'queued'}
                            onClick={() => submit('remove', q.ID)}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
                {remind && (
                  <div className="focus-summary" role="status">
                    <span>
                      {waitingCount} 项等待 · {requests.length} 个决定
                    </span>
                    <button
                      onClick={() => {
                        save()
                        open('inbox')
                      }}
                    >
                      现在处理
                    </button>
                    <button onClick={() => hideNotice(signature)}>稍后再看</button>
                  </div>
                )}
                {pending && renderDecision(pending)}
                <section className="composer">
                  <textarea
                    aria-label={agentLabel + ' 消息'}
                    ref={input}
                    readOnly={busy}
                    value={text}
                    placeholder={
                      offline
                        ? '可先写草稿，恢复连接后发送'
                        : active
                          ? '输入后续任务，或立即引导当前轮次…'
                          : '输入任务，按 Enter 发送，Shift + Enter 换行…'
                    }
                    onChange={(e) => {
                      edit(e.target.value)
                      drafts.set(key, e.target.value)
                    }}
                    onKeyDown={(e) => enterToSend(e, send)}
                  />
                  <div>
                    {!id && (
                      <Dropdown
                        heading="选择本机执行者"
                        prefix={<AgentIcon id={agentId} />}
                        label="会话 Agent"
                        options={[
                          { value: 'codex', label: 'Codex' },
                          { value: 'zcode', label: 'ZCode', description: '独立发行版 · 文本分析' },
                          { value: 'agy', label: 'Antigravity', description: 'CLI · 专用权限配置' },
                          {
                            value: 'dsh',
                            label: 'DeepSeek Harness',
                            description: 'ACP · 独立配置',
                          },
                          {
                            value: 'opencode-acp',
                            label: 'OpenCode ACP',
                            description: '可附加指定源码',
                          },
                          { value: 'opencode', label: 'OpenCode · 兼容模式' },
                        ].sort(
                          (a, b) =>
                            (preferred.includes(a.value) ? preferred.indexOf(a.value) : 99) -
                            (preferred.includes(b.value) ? preferred.indexOf(b.value) : 99),
                        )}
                        value={agentId}
                        select={(v) => {
                          setAgent(v)
                          chooseModel('auto')
                        }}
                        busy={busy}
                      />
                    )}
                    {!id && !connected ? (
                      <button className="link" onClick={settings}>
                        {probe.loading ? '检测中…' : '接入 Agent'}
                      </button>
                    ) : (
                      <span className="fixed-agent">
                        {id && (
                          <>
                            <AgentIcon id={agentId} />
                            {agentLabel}
                            <i />
                          </>
                        )}
                        {session?.Model ||
                          (agentId === 'zcode' ? (
                            installation?.DefaultModel || '核对 CLI 模型'
                          ) : agentId === 'agy' ? (
                            installation?.Models?.length ? (
                              <Dropdown
                                label="Antigravity 模型"
                                heading="当前 CLI 账号"
                                busy={busy}
                                value={model === 'auto' ? installation.DefaultModel || '' : model}
                                options={installation.Models.map((value) => ({
                                  value,
                                  label: value,
                                }))}
                                select={chooseModel}
                              />
                            ) : (
                              installation?.DefaultModel || '登录后选择'
                            )
                          ) : agentId === 'dsh' ? (
                            'deepseek-v4-flash'
                          ) : isOpen ? (
                            preferences.OpenModel || installation?.Models?.[0] || '请配置模型'
                          ) : null) ||
                          (!codexChoices.length ? (
                            '本机默认模型'
                          ) : (
                            <Dropdown
                              label="分配模型"
                              heading="按会话负载选择"
                              options={[
                                {
                                  label: pool.Models.length
                                    ? '自动轮询'
                                    : preferences.Products?.codex?.Default ||
                                      installation?.DefaultModel ||
                                      '本机默认模型',
                                  value: 'auto',
                                },
                                ...codexChoices.map((value) => ({
                                  value,
                                  label: value,
                                  description: '占用 ' + (pool.Loads[value] ?? 0),
                                })),
                              ]}
                              value={model}
                              select={chooseModel}
                              busy={busy}
                            />
                          ))}
                      </span>
                    )}
                    {proposal && !session?.TaskID && (
                      <Dropdown
                        heading="文件用途"
                        label="文件用途"
                        options={[
                          { value: 'read', label: '查阅' },
                          { value: 'propose', label: '建议修改' },
                        ]}
                        busy={busy}
                        value={canRead ? 'read' : 'propose'}
                        select={(v) => {
                          setRead({ ...readChoices, [key]: v === 'read' })
                          modify({ ...paths, [key]: '' })
                        }}
                      />
                    )}
                    {(canEdit || canRead) && (
                      <button
                        type="button"
                        disabled={busy}
                        className="edit-trigger"
                        aria-label={fileAction}
                        title={path || fileAction}
                        onClick={() => open('edit')}
                      >
                        <FilePenLine size={15} />
                        <span>{path || fileAction}</span>
                      </button>
                    )}
                    {queueing ? (
                      <>
                        <button disabled={!canSend} className="add-next" onClick={send}>
                          <ListPlus size={14} />
                          排队
                        </button>
                        {active && features?.Steer && (
                          <button
                            className="guide"
                            disabled={!canGuide || !text.trim()}
                            onClick={() => submit('steer')}
                          >
                            <Zap size={14} />
                            立即引导
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <button
                          aria-label="发送"
                          className="send"
                          disabled={!canSend}
                          onClick={send}
                        >
                          <ArrowUp size={18} />
                        </button>
                      </>
                    )}
                    {state === 'testing' && (
                      <button
                        className="send stop"
                        aria-label="停止测试"
                        disabled={busy}
                        onClick={() => submit('stop', session?.ExecutionID)}
                      >
                        <Square size={12} fill="currentColor" />
                      </button>
                    )}
                    {active && features?.Interrupt && (
                      <button
                        className="send stop"
                        disabled={busy}
                        aria-label="停止"
                        onClick={() => submit('stop')}
                      >
                        <Square size={12} fill="currentColor" />
                      </button>
                    )}
                  </div>
                </section>
                <footer>
                  <Monitor size={14} />
                  <button className="live-path" title={directory} onClick={manage}>
                    本地环境
                  </button>
                  {automatic && <small>预计使用 {predicted}</small>}
                  <span>
                    <ShieldCheck size={14} />
                    {path
                      ? canRead
                        ? '发送时仅附加所选源码'
                        : '发送时读取文件 · 确认后写入'
                      : state === 'testing'
                        ? '验证中'
                        : pending?.Kind === 'plan'
                          ? '等待写入许可'
                          : '只读'}
                  </span>
                </footer>
              </div>
              {change?.Exit != null && !reviewing && !code && (
                <button className="result-entry" onClick={() => inspect(change.CommandID)}>
                  查看验证结果 · 退出码 {change.Exit}
                </button>
              )}
            </main>
          ))}
        {code && !bots && (
          <CodePreview page={code} close={() => readCode(undefined)} back={!!reviewing} />
        )}
        {reviewing && !code && (
          <ChangeReview
            changes={session?.Changes ?? []}
            select={inspect}
            x={reviewing}
            close={() => {
              inspect('')
              enlarge(false)
            }}
            wide={wide}
            expand={() => enlarge(!wide)}
            seen={viewed.has(reviewing.CommandID)}
            mark={() => {
              mark(new Set(viewed).add(reviewing.CommandID))
              notice(signature)
            }}
          />
        )}
      </div>
      {preview && (
        <PreviewDialog
          title="单个 Agent · 任务预览"
          close={() => {
            showPreview(false)
          }}
          busy={busy}
        >
          <section className="allocation">
            <AllocationSummary
              project={project?.Name || directory}
              branch={project?.Branch}
              task={text}
              agent={agentId}
              name={agentLabel}
              model={predicted}
              mode={automatic ? '自动轮询' : '固定模型'}
              load={'占用 ' + (pool.Loads[predicted] ?? 0) + ' 个会话'}
            />
            {canIsolate && (
              <label className="allocation-isolate">
                <input
                  type="checkbox"
                  checked={isolated}
                  onChange={(e) => isolate(e.target.checked)}
                />
                <span>
                  使用独立工作区<small>批准首次修改后创建独立分支和工作树。</small>
                </span>
              </label>
            )}
            <p>预览不占用模型。确认时按最新负载分配。</p>
            <footer className="review-actions">
              <button
                disabled={busy}
                onClick={() => {
                  showPreview(false)
                }}
              >
                返回编辑
              </button>
              <button
                className="primary"
                disabled={!canSend || busy}
                onClick={() => void submit('new')}
              >
                开始执行
              </button>
            </footer>
          </section>
        </PreviewDialog>
      )}

      {dialog === 'records' && session && (
        <ExecutionHistory session={session} close={() => open('')} />
      )}
      {dialog === 'edit' && (
        <EditFile
          readOnly={!!canRead}
          path={path}
          close={() => open('')}
          save={(value) => {
            memory.paths = { ...paths, [key]: value }
            modify(memory.paths)
            open('')
            requestAnimationFrame(() => input.current?.focus())
          }}
        />
      )}
      {(dialog === 'settings' || dialog === 'profile') && (
        <LiveSettings
          initial={dialog === 'profile' ? '个人资料' : undefined}
          preferences={preferences}
          save={(p) => {
            setPreferences(p)
            setAgent(p.DefaultAgent || preferred[0] || 'codex')
            chooseModel('auto')
          }}
          theme={theme}
          apply={setTheme}
          timing={timing}
          reminder={setTiming}
          close={() => open('')}
        >
          {(draft, edit) => (
            <>
              <AgentHistory
                codex={codex}
                open={openCode}
                project={projectID}
                preferences={preferences}
                form={draft}
                edit={edit}
                save={setPreferences}
                legacy={pool.Models}
              >
                <LiveModels
                  pool={pool}
                  sessions={sessions}
                  update={(p) => {
                    chooseModel('auto')
                    updatePool(p)
                  }}
                />

                <p className="pref-note">
                  使用本机账号和默认模型，发送消息可能消耗额度。请仅选择可信安装和项目。仅显式指定文件后才发送源码。宿主写入和测试需分别确认。
                </p>
              </AgentHistory>
            </>
          )}
        </LiveSettings>
      )}
      {dialog === 'search' && (
        <SearchCatalog projects={projects} sessions={sessions} pick={pick} close={() => open('')} />
      )}
      {dialog === 'projects' && (
        <ManageProjects
          projects={projects}
          sessions={sessions}
          pick={overview}
          close={() => open('')}
          folder={folder}
          busy={busy}
        />
      )}
    </DesktopFrame>
  )
}
