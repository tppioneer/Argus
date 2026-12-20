import {
  WinBar,
  Heading as WinHeading,
  HistoryRow,
  OneThread,
  jump,
  link,
  records,
  putRows,
} from '../../components/shell/Windows'
import { SettingsGear } from '../../components/shell/SettingsGear'
import { openSettings, openAgentSettings } from '../settings/center'
import { History as HistoryIcon } from 'lucide-react'
import {
  type Thread,
  agents as sessionAgents,
  logos as sessionLogos,
  projects as projectNames,
} from '../history/model'
import { catalog, sessionPath } from '../history/workspaces'
import { useState, useEffect, useMemo, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Inbox,
  SquarePen,
  PanelLeft,
  PanelRight,
  Search,
  Bot,
  Archive,
  Plus,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Ellipsis,
  Check,
  Pin,
  PinOff,
  Trash2,
  SquareTerminal,
  ArchiveRestore,
  Pencil,
  GitBranch,
  MessageCircle,
  Moon,
  Sun,
  X,
  ListFilter,
  CircleHelp,
  FolderInput,
  FolderKanban,
  ArrowRightLeft,
} from 'lucide-react'
import {
  type Message,
  type Project,
  type Session,
  sessionAgent,
  sourceAgent,
  type Preferences,
  usePersistedState,
  defaultProjects,
  defaultSessions,
  defaultBots,
  defaultModels,
  readThreadModels,
  readThreadBots,
  repairBotDefaults,
  task,
  answerFor,
  stamp,
  uid,
} from './store'
import Chat from './Chat'
import { LinkProvider } from './rich/LocalLinks'
import { sessionSources } from './rich/sessionSources'
import SourcePane from './rich/SourcePane'
import { guardrailsEnabled } from '../guardrails/config'
import { boundProject, canSendThread, threadScope } from './guardedThread'
import Changes from './Changes'
import {
  type MenuItem,
  Menu,
  Modal,
  IBtn,
  ProjectIcon,
  NameForm,
} from '../../components/shell/kit'
import './style.css'
import ThreadInbox, { Checkpoint, examples } from './ThreadInbox'
import './threadInbox.css'
import { threadRoute } from './route'
import { importedResults, linkedThread } from './search'
import './thread.css'
import './rich/replies.css'
import { localReply } from './rich/localSamples'
import { followUp } from './rich/samples'
import { publishPrompt, publishReceipt, type PublishSettings } from './handoff/publish'
import {
  actionSource,
  demoProjects,
  demoSessions,
  publishSessions,
  origin,
  transfer,
} from './handoff/state'
import { AgentLogo, agentName, options, optionsForCurrent, type Actions } from './handoff/Actions'

type Dialog =
  | { type: 'projects' | 'archive' | 'settings' | 'models' | 'search' | 'info' }
  | { type: 'project'; p?: Project }
  | { type: 'rename' | 'choose'; x: Session }
  | { type: 'confirm'; title: string; body: string; action: () => void }

type ProjectDialogProps = {
  projects: Project[]
  actives: Session[]
  close: () => void
  setDialog: (dialog: Dialog) => void
  createSession: (project: Project) => void
  activate: (session: Session) => void
  remove: (project: Project) => void
}
type FindProps = Pick<ProjectDialogProps, 'projects' | 'activate' | 'close'> & {
  sessions: Session[]
  archive: boolean
  remove: (session: Session) => void
}
function ThreadResult({ r }: { r: Thread }) {
  return (
    <div>
      <button onClick={() => link('history.html#thread-' + r.id)}>
        <img alt="" src={sessionLogos[r.a]} width="18" height="18" />
        <span className="ellipsis">
          {r.title}
          <small>
            {projectNames[r.p]} · {sessionAgents[r.a]}
          </small>
        </span>
        <ChevronRight size={15} />
      </button>
    </div>
  )
}
function Find({ archive, sessions, projects, activate, close, remove }: FindProps) {
  const [q, set] = useState('')
  const known = records()
  const { active, past } = importedResults(archive ? [] : known, projects, q)
  const rows = sessions.filter(
    (s) =>
      !!s.archived === archive &&
      (archive || !linkedThread(known, s)?.hist) &&
      [
        s.title,
        projects.find((x) => x.id === s.pid)?.name,
        s.id === 's0' && task,
        ...s.messages.map((m) => m.text),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase().trim()),
  )
  return (
    <Modal title={archive ? '已归档' : '搜索会话'} onClose={close} styleName="find">
      <div className="finder">
        <Search size={17} />
        <input
          placeholder="搜索项目、会话和消息"
          aria-label="搜索项目、会话和消息"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      <div className="results">
        {rows.map((s) => {
          const p = projects.find((x) => x.id === s.pid)
          return (
            <div key={s.id}>
              <button onClick={() => activate(s)}>
                <ProjectIcon icon={p?.icon} />
                <span className="ellipsis">
                  {s.title}
                  <small>{p?.name}</small>
                </span>
                {archive ? (
                  <span className="restore">
                    <ArchiveRestore size={15} />
                    恢复
                  </span>
                ) : (
                  <ChevronRight size={15} />
                )}
              </button>
              {archive && <IBtn icon={Trash2} title="删除会话" onClick={() => remove(s)} />}
            </div>
          )
        })}
        {active.map((row) => (
          <ThreadResult key={row.id} r={row} />
        ))}
        {past.length > 0 && (
          <>
            <div className="wFound">
              <HistoryIcon size={15} />
              历史会话 · {past.length}
            </div>
            {past.map((row) => (
              <ThreadResult key={row.id} r={row} />
            ))}
          </>
        )}
        {!rows.length && !past.length && !active.length && (
          <p className="no-results">
            {q ? '没有找到匹配的会话' : archive ? '没有已归档的会话' : '暂无会话'}
          </p>
        )}
      </div>
    </Modal>
  )
}
function Projects({
  projects,
  actives,
  close,
  setDialog,
  createSession,
  activate,
  remove,
}: ProjectDialogProps) {
  const indexed = records()
  return (
    <Modal title="项目管理" onClose={close} styleName="manage-projects">
      <div className="project-overview">
        {projects.map((p) => {
          const id = catalog.index(p.id)
          const list = actives.filter((s) => s.pid === p.id)
          return (
            <div key={p.id}>
              <button
                className="open-project"
                title={'打开 ' + p.name}
                onClick={() => (id >= 0 ? jump(id) : list[0] ? activate(list[0]) : createSession(p))}
              >
                <ProjectIcon icon={p.icon} />
                <span className="ellipsis">
                  {p.name}
                  <small className="ellipsis">{p.path || '未指定路径'}</small>
                </span>
              </button>
              {id >= 0 ? (
                <button className="wProjStats" onClick={() => jump(id)}>
                  <b>{indexed.filter((i) => !i.hist && i.p === id).length} 个会话</b>
                  <small>{indexed.filter((i) => i.hist && i.p === id).length} 个历史会话</small>
                </button>
              ) : (
                <span>{list.length} 个会话</span>
              )}
              <IBtn
                title={'编辑 ' + p.name}
                icon={Pencil}
                size={15}
                onClick={() => setDialog({ type: 'project', p })}
              />
              {projects.length > 1 && (
                <IBtn title={'删除 ' + p.name} icon={Trash2} size={15} onClick={() => remove(p)} />
              )}
            </div>
          )
        })}
      </div>
      <div className="actions">
        <button className="btn primary" onClick={() => setDialog({ type: 'project' })}>
          <Plus size={16} />
          新建项目
        </button>
      </div>
    </Modal>
  )
}
function Grip({ preview }: { preview: boolean }) {
  const [width, resize] = usePersistedState('rightWidth', null)
  useEffect(() => {
    document.documentElement.style.setProperty(
      '--panel-width',
      width ? width + 'px' : preview ? '38vw' : '29.8vw',
    )
  }, [width, preview])
  function adjust(pos: number) {
    resize(Math.round(Math.min(Math.max(354, innerWidth - pos), Math.min(innerWidth * 0.39, 640))))
  }
  return (
    <div
      className="resize-line"
      role="separator"
      aria-orientation="vertical"
      tabIndex={0}
      aria-label="拖动调整右侧面板宽度，双击重置"
      onDoubleClick={() => resize(null)}
      onPointerDown={(e) => {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId) && e.buttons === 1) adjust(e.clientX)
      }}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
        e.preventDefault()
        adjust(e.currentTarget.getBoundingClientRect().left + (e.key === 'ArrowLeft' ? -12 : 20))
      }}
    />
  )
}
function App() {
  const [start] = useState(() => threadRoute(window.location.hash))
  // The prototype route is deliberately isolated from the user's other sessions.
  const publishDemo = window.location.hash === '#publish'
  const pilot = publishDemo || window.location.hash === '#handoff'
  const [configFor, configure] = useState<string | null>(null)
  const [projects, setProjects] = usePersistedState(
      'projects',
      pilot ? demoProjects : defaultProjects,
      pilot,
    ),
    [sessions, setSessions] = usePersistedState(
      'chats',
      publishDemo ? publishSessions : pilot ? demoSessions : defaultSessions,
      pilot,
    )
  const [bots, setBots] = usePersistedState('bots', defaultBots),
    [models, setModels] = usePersistedState('models', defaultModels)
  const [current, select] = usePersistedState('current', pilot ? origin : 's0', pilot),
    [settings, save] = usePersistedState('settings', { theme: 'light', name: 'Alex Chen' })
  const [dialog, setDialog] = useState<Dialog | null>(start.dialog),
    [notice, say] = useState('')
  const [mobile, narrow] = useState(innerWidth < 960),
    [side, sidebar] = useState(innerWidth >= 960)
  const [panel, right] = useState(innerWidth >= 1120 && current === 's0'),
    [focusFile, focus] = useState<{ index: number; t: number } | null>(null),
    [busy, setBusy] = useState<Record<string, boolean>>({})
  const [term, terminal] = useState(false),
    [order, sort] = usePersistedState('order', 'recent')
  const [tray, showTray] = useState(start.tray)
  const [resolutions, resolved] = usePersistedState('thread-answers', {}, pilot)
  const [checkpoint, cue] = useState<string | null>(null)
  const [hushed, hush] = useState(false)
  const paused = examples.filter((e) => !resolutions[e.id])
  const restore = useRef<[HTMLTextAreaElement, number, number] | null>(null)
  function openTray() {
    const text = document.querySelector<HTMLTextAreaElement>('.composer textarea')
    if (text) restore.current = [text, text.selectionStart, text.selectionEnd]
    showTray(true)
  }
  function dismiss() {
    cue(null)
    hush(true)
  }
  function back() {
    dismiss()
    showTray(false)
    const saved = restore.current
    if (saved)
      requestAnimationFrame(() => {
        const [text, start, end] = saved
        if (text.isConnected && text.value) {
          text.focus({ preventScroll: true })
          text.setSelectionRange(start, end)
        }
        restore.current = null
      })
  }
  function confirm(row: (typeof examples)[number], answer: string) {
    const target = sessions.find((session) => session.id === row.session)
    const scope =
      guardrailsEnabled && target
        ? threadScope(
            target,
            projects.find((p) => p.id === target.pid),
          )
        : undefined
    const selected = models.find((m) => m.id === target?.modelId)
    if (!target || !selected?.enabled) {
      toast(target ? '请在原会话选择可用模型后再确认' : '找不到原会话，无法确认')
      return false
    }
    if (guardrailsEnabled && (!scope || !canSendThread(scope, selected))) {
      toast('请先在对应会话切换到内部模型，再回来确认')
      return false
    }
    resolved((old) => ({ ...old, [row.id]: answer }))
    setSessions((ss) =>
      ss.map((rowSession) =>
        rowSession.id !== row.session
          ? rowSession
          : {
              ...rowSession,
              ...(scope && { historyScope: scope }),
              messages: [
                ...rowSession.messages,
                { role: 'a', text: row.question, bot: row.name },
                { role: 'u', text: answer },
              ],
            },
      ),
    )
    return true
  }
  function signal() {
    cue(current)
    hush(false)
  }
  function setPolicy(on: boolean) {
    save({ ...settings, focus: on })
    hush(false)
    cue(null)
  }
  const toRef = useRef<number | undefined>(undefined),
    timers = useRef<Record<string, number>>({})
  const toast = (msg: string) => {
    say(msg)
    clearTimeout(toRef.current)
    toRef.current = window.setTimeout(() => say(''), 2400)
  }
  const close = () => setDialog(null)
  const [source, refresh] = useState(records)
  function modelFor(row: Session) {
    return linkedThread(source, row)
  }
  const imported = importedResults(source, projects, '').active
  const actives = sessions.filter((s) => !s.archived && !modelFor(s)?.hist)
  function moveHistory(row: Session) {
    const slot = modelFor(row)
    const update = source.map((i) =>
      i === slot ? { ...i, hist: true, pin: false, managed: true } : i,
    )
    putRows(update)
    refresh(update)
    toast('已移回历史会话')
  }
  const s = actives.find((x) => x.id === current) || actives[0]
  const selectedProject = projects.find((p) => p.id === s?.pid) || projects[0]
  const project = selectedProject.branch ? selectedProject : { ...selectedProject, branch: 'main' }
  const [preview, setPreview] = useState<{ session: string; path: string } | null>(null)
  const sources = useMemo(
    () =>
      sessionSources(
        { id: s?.id, messages: s?.messages ?? [], discarded: s?.discarded, handoff: s?.handoff },
        project?.path || '',
      ),
    [s?.id, s?.messages, s?.discarded, s?.handoff, project?.path],
  )
  const file = preview && preview.session === s?.id ? sources.resolve(preview.path) : undefined
  const showRight = panel || !!file
  function closeRight() {
    setPreview(null)
    right(false)
  }
  const persona = bots.find((b) => b.id === s?.botId) || bots[0]
  const bot = s
    ? { ...persona, name: agentName(sessionAgent(s)), modelId: s.modelId }
    : persona
  const model = models.find((m) => m.id === s?.modelId) ?? {
    id: s?.modelId ?? '',
    name: '请选择模型',
    provider: '',
    enabled: false,
  }
  const updateById = (id: string, patch: Partial<Session>) =>
    setSessions((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  const update = (patch: Partial<Session>) => updateById(s.id, patch)
  const patchProject = (id: string, patch: Partial<Project>) =>
    setProjects((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  function manage(name: 'bots' | 'chat' | 'models') {
    if (name === 'bots') {
      link('bot.html')
      return
    }
    if (name === 'models') {
      openAgentSettings('models')
      return
    }
    if (tray) back()
    close()
    terminal(false)
    if (mobile) sidebar(false)
  }
  function activate(x: Session) {
    if (x.archived) {
      updateById(x.id, { archived: false })
      toast('已恢复会话')
    }
    patchProject(x.pid, { closed: false })
    setPreview(null)
    select(x.id)
    manage('chat')
    focus(null)
    right(x.id === 's0' && x.handoff?.stage !== 'sent' && innerWidth >= 1120)
  }
  // Refresh only the original demo pair. Preserve follow-ups and user-authored drafts.
  useEffect(() => {
    const sample = actives.find((row) => row.id === 's1')
    if (!sample) return
    if (
      sample.messages[0]?.text === '如何降低首页的首屏加载时间？' &&
      sample.messages[1]?.text ===
        '建议先看 LCP 对应的资源。首屏大图应按视口选择尺寸，并优先加载。折叠区域的组件可以按需加载。'
    ) {
      updateById(sample.id, {
        messages: [...defaultSessions[1].messages, ...sample.messages.slice(2)],
      })
    }
    if (window.location.hash === '#reply') activate(sample)
  }, [])
  function projectRows(p: Project) {
    const list = actives.filter((x) => x.pid === p.id)
    return list.sort(
      (a, b) =>
        Number(!!b.pinned) - Number(!!a.pinned) ||
        (order === 'recent' ? 0 : a.title.localeCompare(b.title, 'zh-Hans')),
    )
  }
  const active = s && actionSource(s, project)
  const actions: Actions | undefined = active?.handoff
    ? {
        s: active,
        busy,
        sessions,
        visit: (id) => {
          const row = sessions.find((x) => x.id === id)
          if (row) activate(row)
          else toast('该会话已删除')
        },
        toast,
        configOpen: configFor === s.id,
        configure: (show) => configure(show ? s.id : null),
        publish: (settings) => {
          const h = active.handoff
          if (
            !h ||
            !['active', 'continued'].includes(h.stage) ||
            s.archived ||
            s.committed ||
            s.discarded ||
            busy[s.id] ||
            s.mode === '只读模式' ||
            s.pid !== project.id ||
            h.root !== project.path ||
            h.branch !== project.branch
          )
            return false
          const text = publishPrompt(settings, h.branch)
          return !!text && send(text, [], settings)
        },
        switchTo: (agentId, targetId, note) => {
          const dest = targetId ? sessions.find((x) => x.id === targetId) : undefined
          if (!active.handoff || busy[s.id] || (targetId && (!dest || busy[targetId]))) return
          const option = options(active, project, readThreadModels(), dest).find(
            (r) => r.id === agentId,
          )
          const result =
            option &&
            transfer(
              active,
              project,
              option,
              targetId ?? uid(),
              agentName(active.handoff.agent),
              agentName(agentId),
              dest,
              note,
            )
          if (!result) {
            toast('接手条件已变化，请重新选择')
            return
          }
          const { original, resumed } = result
          const id = resumed.id
          setSessions((xs) => [
            resumed,
            original,
            ...xs.filter((row) => row.id !== id && row.id !== s.id),
          ])
          activate(resumed)
          setBusy((old) => ({ ...old, [id]: true }))
          timers.current[id] = window.setTimeout(() => {
            setBusy((old) => ({ ...old, [id]: false }))
            const review: Message = {
              role: 'a',
              bot: agentName(agentId),
              agentId,
              time: '14:29',
              step: 'reviewed',
              text: resumed.handoff?.review
                ? `我已接手。已确认的同邮箱规则为「${resumed.handoff.review.rule}」。接下来会${resumed.handoff.review.next}`
                : resumed.mode === '只读模式'
                  ? '我已接手，当前为只读模式。我会先检查回调测试范围。'
                  : '我已核对工作区里的 3 个文件，登录逻辑不需要重写。接下来会用现有的 OAuth 模拟服务补齐回调测试。',
            }
            setSessions((xs) =>
              xs.map((row) =>
                row.id === id ? { ...row, messages: [...row.messages, review] } : row,
              ),
            )
          }, 1350)
        },
      }
    : undefined
  function send(text: string, files: string[], publish?: PublishSettings) {
    if (busy[s.id]) return false
    const sender = publish ? active : s
    if (!sender) return false
    if (sender.handoff) {
      if (sender.handoff.stage === 'sent' || sender.handoff.stage === 'quota') return false
      const route = optionsForCurrent(sender, project, publish ? readThreadModels() : models)
      if (!route || route.reason || route.model.id !== s.modelId) {
        toast('当前 Agent 或模型不可用，请检查接入设置')
        return false
      }
    }
    if (!model.enabled) {
      toast('原模型已停用或删除，请重新选择模型')
      return false
    }
    const scope = guardrailsEnabled ? threadScope(s, project, files.length > 0) : undefined
    if (scope && !canSendThread(scope, model)) {
      toast('请先切换到可用的内部模型')
      return false
    }
    if (!sender.handoff) signal()
    const id = s.id,
      title = s.title === '新会话' ? (text || files[0]).slice(0, 22) : s.title
    const u: Message = { text, role: 'u', files, time: stamp(), publish }
    setSessions((xs) => [
      {
        ...s,
        title,
        messages: [...s.messages, u],
        // A generated request is independent of the text the user is still drafting.
        draft: publish ? s.draft : '',
        time: '刚刚',
        ...(scope && { historyScope: scope, draftScope: publish ? s.draftScope : undefined }),
      },
      ...xs.filter((x) => x.id !== id),
    ])
    setBusy((o) => ({ ...o, [id]: true }))
    timers.current[id] = window.setTimeout(() => {
      setBusy((o) => ({ ...o, [id]: false }))
      const example = publish
        ? { publish, text: publishReceipt(publish, publishDemo && s.id === origin) }
        : !files.length && (s.id === 's1' || /首屏|lcp/i.test(text))
          ? (localReply(text) ?? followUp(text))
          : undefined
      const msg: Message = {
        role: 'a',
        bot: bot.name,
        agentId: sessionAgent(sender),
        ...(example ?? {
          text: text
            ? answerFor(text, bot, project)
            : '已收到附件名称。演示模式无法读取文件内容，你可以将文字粘贴到输入框。',
        }),
        time: stamp(),
      }
      setSessions((xs) =>
        xs.map((x) => (x.id === id ? { ...x, messages: [...x.messages, msg] } : x)),
      )
    }, 1100)
    return true
  }
  function stop() {
    clearTimeout(timers.current[s.id])
    setBusy((o) => ({ ...o, [s.id]: false }))
    toast('已停止生成')
  }
  function openFile(index: number) {
    setPreview(null)
    focus({ index, t: Date.now() })
    right(true)
  }
  const ask = (title: string, body: string, action: () => void) =>
    setDialog({ type: 'confirm', title, body, action })
  const deleteSession = (x: Session) =>
    ask('删除会话？', '将永久删除「' + x.title + '」及其本地聊天记录。', () => {
      setSessions((xs) => xs.filter((t) => t.id !== x.id))
      toast('已删除会话')
    })
  const sessionItems = (x: Session): MenuItem[] => [
    [
      x.pinned ? '取消置顶' : '置顶会话',
      () => updateById(x.id, { pinned: !x.pinned }),
      x.pinned ? PinOff : Pin,
    ],
    ['重命名', () => setDialog({ type: 'rename', x }), Pencil],
    ...(modelFor(x) ? [['移回历史会话', () => moveHistory(x), HistoryIcon] as const] : []),
    ...(!x.handoff
      ? [['移至项目', () => setDialog({ type: 'choose', x }), FolderInput] as const]
      : []),
    [
      '归档会话',
      () => {
        updateById(x.id, { archived: true })
        toast('会话已归档')
      },
      Archive,
    ],
    null,
    ['删除会话', () => deleteSession(x), Trash2, 'red'],
  ]
  const deleteProject = (p: Project) =>
    ask(
      '删除「' + p.name + '」？',
      '同时删除此项目中全部本地会话，包括已归档的记录。不影响磁盘上的文件。',
      () => {
        setProjects((ps) => ps.filter((x) => x.id !== p.id))
        setSessions((xs) => xs.filter((x) => x.pid !== p.id))
        toast('已删除项目')
      },
    )
  function projectItems(p: Project): MenuItem[] {
    return [
      ['新建会话', () => createSession(p), SquarePen],
      ['编辑项目', () => setDialog({ type: 'project', p }), Pencil],
      [
        '归档项目会话',
        () => {
          setSessions((xs) => xs.map((x) => (x.pid === p.id ? { ...x, archived: true } : x)))
          toast('此项目的会话已归档')
        },
        Archive,
      ],
      ...(projects.length > 1
        ? [null, ['删除项目', () => deleteProject(p), Trash2, 'red'] as const]
        : []),
    ]
  }
  useEffect(() => {
    const q = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () =>
      (document.documentElement.dataset.theme =
        settings.theme === 'auto' ? (q.matches ? 'dark' : 'light') : settings.theme)
    apply()
    q.addEventListener('change', apply)
    return () => q.removeEventListener('change', apply)
  }, [settings.theme])
  useEffect(() => {
    function resize() {
      let small = innerWidth < 960
      if (small !== mobile) {
        narrow(small)
        sidebar(!small)
      }
      if (innerWidth < 1120 && panel) right(false)
    }
    const dismissOverlay = (e: KeyboardEvent) => {
      if (
        e.key !== 'Escape' ||
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector('dialog[open], .menu')
      )
        return
      if (tray) back()
      else if (file) setPreview(null)
      else if (term) terminal(false)
      else if (mobile && side) sidebar(false)
      else if (panel && innerWidth < 1120) right(false)
    }
    addEventListener('keydown', dismissOverlay)
    addEventListener('resize', resize)
    return () => {
      removeEventListener('keydown', dismissOverlay)
      removeEventListener('resize', resize)
    }
  })
  const type = dialog?.type
  useEffect(() => {
    if (type === 'settings' || type === 'models') {
      setDialog(null)
      if (type === 'models') openAgentSettings('models')
      else openSettings()
    }
  }, [type])
  useEffect(() => {
    function reloadAgents() {
      const next = readThreadModels()
      setModels(next)
      setBots(repairBotDefaults(readThreadBots(), next))
      refresh(records())
    }
    window.addEventListener('argus:agents', reloadAgents)
    return () => window.removeEventListener('argus:agents', reloadAgents)
  }, [setModels, setBots])
  useEffect(() => {
    const sync = (e: Event) => {
      const next = (e as CustomEvent<Preferences>).detail
      if (!next) return
      if ((next.focus !== false) !== (settings.focus !== false)) {
        cue(null)
        hush(false)
      }
      save(next)
    }
    window.addEventListener('argus:preferences', sync)
    return () => window.removeEventListener('argus:preferences', sync)
  }, [save, settings.focus])
  const p = dialog?.type === 'project' ? dialog.p : undefined
  function openProject(p: Project) {
    const id = catalog.index(p.id)
    if (id >= 0) jump(id)
    else setDialog({ type: 'project', p })
  }
  function createSession(p: Project) {
    link(guardrailsEnabled ? 'modes.html?project=' + boundProject(p) + '#select' : sessionPath(p))
  }
  // Navigate only after the project store has persisted the new stable ID.
  const pendingProject = useRef<string | null>(null)
  useEffect(() => {
    if (!pendingProject.current) return
    const created = projects.find((p) => p.id === pendingProject.current)
    pendingProject.current = null
    if (created) createSession(created)
  }, [projects])
  const bItems = (branch: string): MenuItem[] =>
    ['main', 'develop', 'feature/auth'].map((n) => [
      n,
      () => {
        patchProject(project.id, { branch: n })
        toast('演示分支已切换至 ' + n)
      },
      GitBranch,
      n === branch,
    ])
  return (
    <div className="workbench">
      <WinBar
        group={!tray ? project.name : null}
        openGroup={() => openProject(project)}
        page={tray ? '待处理' : '项目会话'}
      />
      {mobile && side && (
        <button className="backdrop" aria-label="关闭侧边栏" onClick={() => sidebar(false)} />
      )}
      {side && (
        <aside className="sidebar">
          <div className="window">
            <div className="lights" aria-hidden>
              <i />
              <i />
              <i />
            </div>
            <IBtn icon={PanelLeft} title="收起侧边栏" onClick={() => sidebar(false)} size={18} />
          </div>
          <div className="nav">
            {(
              [
                [SquarePen, '新建会话', () => createSession(project)],
                [Search, '搜索', () => setDialog({ type: 'search' })],
                [Inbox, '待处理', () => (tray ? back() : openTray()), true],
                [Bot, '我的 Bot', () => manage('bots')],
              ] as const
            ).map(([Icon, title, fn, inbox]) => (
              <button key={title} className={tray && inbox ? 'current' : ''} onClick={fn}>
                <Icon size={18} />
                {title}
                {inbox && !!paused.length && <b className="th-count">{paused.length}</b>}
              </button>
            ))}
          </div>
          <div className="projects-title">
            <button
              className="projects-link"
              title="项目管理"
              onClick={() => setDialog({ type: 'projects' })}
            >
              项目
              <ChevronRight size={12} />
            </button>
            <Menu
              className="icon-btn"
              label="项目显示选项"
              items={[
                ['项目管理', () => setDialog({ type: 'projects' }), FolderKanban],
                null,
                [
                  order === 'recent' ? '按名称排序' : '按最近会话排序',
                  () => sort(order === 'recent' ? 'alpha' : 'recent'),
                  ListFilter,
                ],
                [
                  '展开全部项目',
                  () => setProjects((xs) => xs.map((y) => ({ ...y, closed: false }))),
                  ChevronDown,
                ],
                [
                  '收起全部项目',
                  () => setProjects((xs) => xs.map((y) => ({ ...y, closed: true }))),
                  ChevronUp,
                ],
              ]}
            >
              <ListFilter size={16} />
            </Menu>
            <IBtn icon={Plus} title="新建项目" onClick={() => setDialog({ type: 'project' })} />
          </div>
          <div className="tree">
            {projects.map((p) => (
              <div className="group" key={p.id}>
                <WinHeading
                  name={p.name}
                  index={p.icon}
                  closed={p.closed}
                  toggle={() => patchProject(p.id, { closed: !p.closed })}
                  create={() => createSession(p)}
                  openProject={() => openProject(p)}
                >
                  <Menu className="icon-btn" label={p.name + ' 项目菜单'} items={projectItems(p)}>
                    <Ellipsis size={15} />
                  </Menu>
                </WinHeading>
                {!p.closed && (
                  <div className="sessions">
                    {projectRows(p).map((row) => (
                      <div
                        className={'row ' + (s?.id === row.id && !tray ? 'current' : '')}
                        key={row.id}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          e.currentTarget.querySelector<HTMLButtonElement>('.menu-key')?.click()
                        }}
                      >
                        <button className="session" onClick={() => activate(row)}>
                          <span className="session-state">
                            {row.pinned ? (
                              <Pin size={12} />
                            ) : row.handoff ? (
                              <AgentLogo id={sourceAgent(row)} size={16} />
                            ) : (
                              <AgentLogo id={sourceAgent(row)} size={15} />
                            )}
                          </span>
                          <span className="ellipsis">{row.title}</span>
                          {row.handoff?.stage === 'quota' && (
                            <i className="qa-dot" title="额度已用尽" />
                          )}
                          {row.handoff?.stage === 'sent' && <span className="qa-sent">已交接</span>}
                        </button>
                        <Menu
                          className="icon-btn menu-key"
                          label={row.title + ' 会话操作'}
                          items={sessionItems(row)}
                        >
                          <Ellipsis size={15} />
                        </Menu>
                      </div>
                    ))}
                    {imported
                      .filter((i) => i.p === catalog.index(p.id))
                      .map((r) => (
                        <OneThread key={r.id} r={r} />
                      ))}
                    <HistoryRow p={catalog.index(p.id)} source={source} />
                    {!projectRows(p).length && !imported.some((i) => i.p === catalog.index(p.id)) && (
                      <button className="empty-row" onClick={() => createSession(p)}>
                        <Plus size={13} />
                        新建会话
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="side-bottom">
            <button onClick={() => setDialog({ type: 'archive' })}>
              <Archive size={17} />
              已归档
            </button>
            <div className="user-profile">
              <button onClick={openSettings}>
                <span className="avatar" />
                <strong className="ellipsis">{settings.name}</strong>
              </button>
              <SettingsGear className="icon-btn" />
            </div>
          </div>
        </aside>
      )}
      <div className="th-work">
        <div className="main">
          <section className="talk">
            <header className="topbar">
              {!side && (
                <IBtn icon={PanelLeft} title="展开侧边栏" size={18} onClick={() => sidebar(true)} />
              )}
              {s ? (
                <>
                  <Menu label="当前会话菜单" className="title" items={sessionItems(s)}>
                    <span className="ellipsis">{s.title}</span>
                    <ChevronDown size={14} />
                  </Menu>
                  <span className="header-split" />
                  <Menu
                    label="选择分支"
                    className="branch"
                    items={
                      s.handoff
                        ? [
                            [
                              s.handoff.branch,
                              () => toast('交接演练沿用当前工作区'),
                              GitBranch,
                              true,
                            ],
                          ]
                        : bItems(project.branch || 'main')
                    }
                    header={project.name}
                  >
                    <GitBranch size={15} />
                    <span>{project.branch || 'main'}</span>
                    <ChevronDown size={12} />
                  </Menu>
                  <div className="tools">
                    <Menu
                      label="后台提醒"
                      align="right"
                      className={'th-focus' + (settings.focus === false ? ' th-live' : '')}
                      header="后台提醒"
                      items={[
                        ['在工作间隙提示', () => setPolicy(true), Moon, settings.focus !== false],
                        ['随时显示摘要', () => setPolicy(false), Sun, settings.focus === false],
                      ]}
                    >
                      {settings.focus === false ? (
                        <>
                          <Sun size={15} />
                          随时查看
                        </>
                      ) : (
                        <>
                          <Moon size={15} />
                          专注中
                        </>
                      )}
                      <ChevronDown size={13} />
                    </Menu>
                    <IBtn
                      icon={SquareTerminal}
                      title="终端"
                      className={term ? 'accent' : ''}
                      size={18}
                      onClick={() => terminal(!term)}
                    />
                    <IBtn
                      icon={PanelRight}
                      title={file ? '收起右侧面板' : panel ? '隐藏变更' : '查看变更'}
                      className={showRight ? 'accent' : ''}
                      size={18}
                      onClick={() => (showRight ? closeRight() : right(true))}
                    />
                    <Menu
                      label="更多操作"
                      className="icon-btn"
                      align="right"
                      items={[
                        ['新建会话', () => createSession(project), SquarePen],
                        ['查看会话信息', () => setDialog({ type: 'info' }), CircleHelp],
                        null,
                        ...(pilot
                          ? [['返回对话工作台', () => link('thread.html'), MessageCircle] as const]
                          : [
                              [
                                '演练切换 Agent',
                                () => link('thread.html#handoff'),
                                ArrowRightLeft,
                              ] as const,
                              [
                                '演练快捷提交',
                                () => link('thread.html#publish'),
                                GitBranch,
                              ] as const,
                            ]),
                        null,
                        ...sessionItems(s),
                      ]}
                    >
                      <Ellipsis size={19} />
                    </Menu>
                  </div>
                </>
              ) : (
                <strong>新建会话</strong>
              )}
            </header>
            {s ? (
              <LinkProvider
                toast={toast}
                sources={sources}
                active={file?.path}
                reveal={(path) => setPreview({ session: s.id, path })}
              >
                <Chat
                  key={s.id}
                  {...{
                    s,
                    bot,
                    model,
                    bots,
                    models,
                    project,
                    update,
                    send,
                    stop,
                    openFile,
                    manage,
                    setDialog,
                    toast,
                  }}
                  chooseProject={() => setDialog({ type: 'choose', x: s })}
                  checkpoint={
                    !s.handoff &&
                    !term &&
                    paused.length > 0 &&
                    !hushed &&
                    (checkpoint === current || settings.focus === false) ? (
                      <Checkpoint pending={paused} open={openTray} later={dismiss} />
                    ) : null
                  }
                  actions={actions}
                  busy={busy[s.id]}
                />
              </LinkProvider>
            ) : (
              <div className="no-chat">
                <MessageCircle size={32} />
                <h2>开始新的会话</h2>
                <button className="btn primary" onClick={() => createSession(project)}>
                  新建会话
                </button>
              </div>
            )}
            {term && s && <TerminalPanel project={project} close={() => terminal(false)} />}
          </section>
          {showRight && s && (
            <>
              <button
                className="changes-veil"
                aria-label={file ? '收起代码预览' : '收起变更'}
                onClick={closeRight}
              />
              <div className="panel-host">
                <Grip preview={!!file} />
                {file && (
                  <SourcePane file={file} showChanges={panel} close={() => setPreview(null)} />
                )}
                {panel && (
                  <div className="changes-slot" hidden={!!file}>
                    <Changes
                      key={s.id}
                      session={s}
                      onConfigure={() => {
                        if (actions) actions.configure(true)
                        else toast('请先回答当前会话中的问题')
                      }}
                      focusFile={focusFile}
                      signal={signal}
                      toast={toast}
                      onUpdate={update}
                      onClose={() => right(false)}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
        {tray && (
          <ThreadInbox
            pending={paused}
            resolutions={resolutions}
            confirm={confirm}
            back={back}
            origin={s?.title || '会话'}
          />
        )}
      </div>
      {(type === 'search' || type === 'archive') && (
        <Find
          archive={type === 'archive'}
          {...{ sessions, projects, activate, close }}
          remove={deleteSession}
        />
      )}
      {type === 'projects' && (
        <Projects
          {...{ projects, actives, close, setDialog, createSession, activate }}
          remove={deleteProject}
        />
      )}
      {type === 'project' && (
        <NameForm
          title={p ? '编辑项目' : '新建项目'}
          original={p || { icon: projects.length % 6 }}
          project
          onClose={close}
          onSave={(value) => {
            if (projects.some((y) => p?.id !== y.id && y.name === value.name))
              return '项目名称已存在'
            if (p) patchProject(p.id, value)
            else {
              const id = uid()
              setProjects((ps) => [{ ...value, id }, ...ps])
              pendingProject.current = id
            }
            close()
            toast(p ? '已保存项目' : '已创建项目')
          }}
        />
      )}
      {dialog?.type === 'rename' && (
        <NameForm
          title="重命名会话"
          original={{ name: dialog.x.title }}
          onClose={close}
          onSave={(v) => {
            updateById(dialog.x.id, { title: v.name })
            close()
          }}
        />
      )}
      {dialog?.type === 'choose' && (
        <Modal title="选择项目" onClose={close}>
          <div className="results">
            {projects.map((y) => (
              <div key={y.id}>
                <button
                  onClick={() => {
                    updateById(dialog.x.id, { pid: y.id })
                    patchProject(y.id, { closed: false })
                    close()
                  }}
                >
                  <ProjectIcon icon={y.icon} />
                  <span className="ellipsis">{y.name}</span>
                  {y.id === dialog.x.pid && <Check className="blue" size={17} />}
                </button>
              </div>
            ))}
          </div>
        </Modal>
      )}
      {dialog?.type === 'confirm' && (
        <Modal title={dialog.title} onClose={close}>
          <p className="copy-body">{dialog.body}</p>
          <div className="actions">
            <button className="btn" onClick={close}>
              取消
            </button>
            <button
              className="btn danger"
              onClick={() => {
                dialog.action()
                close()
              }}
            >
              删除
            </button>
          </div>
        </Modal>
      )}
      {type === 'info' && s && (
        <Modal title="会话信息" onClose={close}>
          {[
            ['项目', project.name],
            ['路径', project.path || '未指定'],
            ['分支', project.branch || 'main'],
            ['来源 Agent', agentName(sourceAgent(s))],
            ['当前 Agent', bot.name],
            ['角色', persona.id === 'codex' ? '默认' : persona.name],
            ['模型', model.name],
            ['权限', s.mode],
          ].map(([k, v]) => (
            <p className="info" key={k}>
              {k}
              <b>{v}</b>
            </p>
          ))}
        </Modal>
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </div>
  )
}
function TerminalPanel({ project, close }: { project: Project; close: () => void }) {
  const [lines, set] = useState(['PowerShell · 本地演示 · 输入 help 查看可用命令'])
  const prompt = 'PS ' + (project.path || project.name) + '>'
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div className="terminal">
      <header>
        终端
        <IBtn icon={X} title="关闭终端" onClick={close} />
      </header>
      <div ref={ref}>
        {lines.map((l, i) => (
          <div key={i}>{l}</div>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const el = e.currentTarget.elements.namedItem('command')
            if (!(el instanceof HTMLInputElement)) return
            const c = el.value.trim(),
              out = {
                pwd: project.path || project.name,
                'get-location': project.path || project.name,
                help: 'Get-Location    git branch    Clear-Host    help',
                'git branch': '* ' + (project.branch || 'main'),
              }[c.toLowerCase()]
            set(
              ['clear', 'cls', 'clear-host'].includes(c.toLowerCase())
                ? []
                : [
                    ...lines,
                    prompt + ' ' + c,
                    typeof out === 'string' ? out : '演示模式不执行此命令',
                  ],
            )
            el.value = ''
            requestAnimationFrame(() => {
              if (ref.current) ref.current.scrollTop = ref.current.scrollHeight
            })
          }}
        >
          <span>{prompt}</span>
          <input name="command" aria-label="模拟命令" autoComplete="off" autoFocus />
          <button type="submit" aria-label="执行模拟命令">
            执行
          </button>
        </form>
      </div>
    </div>
  )
}
const root = document.getElementById('root')
if (root) createRoot(root).render(<App />)
