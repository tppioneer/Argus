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
import { History as HistoryIcon } from 'lucide-react'
import {
  type Thread,
  agents as sessionAgents,
  logos as sessionLogos,
  projects as projectNames,
} from '../history/model'
import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Inbox,
  SquarePen,
  PanelLeft,
  PanelRight,
  Search,
  Bot,
  Boxes,
  Archive,
  Settings,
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
  Laptop,
  X,
  ListFilter,
  CircleHelp,
  FolderInput,
  FolderKanban,
} from 'lucide-react'
import {
  type Message,
  type Project,
  type Session,
  type Preferences,
  historyProject,
  usePersistedState,
  defaultProjects,
  defaultSessions,
  defaultBots,
  defaultModels,
  task,
  answerFor,
  stamp,
  uid,
} from './store'
import Manager from './Manager'
import Chat from './Chat'
import { guardrailsEnabled } from '../guardrails/config'
import { boundProject, canSendThread, threadScope } from './guardedThread'
import Changes from './Changes'
import {
  type MenuItem,
  BIcon,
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

type Dialog =
  | { type: 'projects' | 'archive' | 'settings' | 'search' | 'info' }
  | { type: 'project'; p?: Project }
  | { type: 'rename' | 'choose'; x: Session }
  | { type: 'confirm'; title: string; body: string; action: () => void }

type ProjectDialogProps = {
  projects: Project[]
  actives: Session[]
  close: () => void
  setDialog: (dialog: Dialog) => void
  newChat: (pid: string) => void
  activate: (session: Session) => void
  remove: (project: Project) => void
}
type FindProps = Pick<ProjectDialogProps, 'projects' | 'activate' | 'close'> & {
  sessions: Session[]
  archive: boolean
  remove: (session: Session) => void
}
type ProfileProps = {
  settings: Preferences
  save: (settings: Preferences) => void
  close: () => void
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
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
            if (rows[0]) activate(rows[0])
            else {
              const first = active[0] || past[0]
              if (first) link('history.html#thread-' + first.id)
            }
          }}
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
  newChat,
  activate,
  remove,
}: ProjectDialogProps) {
  const indexed = records()
  return (
    <Modal title="项目管理" onClose={close} styleName="manage-projects">
      <div className="project-overview">
        {projects.map((p) => {
          const id = historyProject(p.id)
          const list = actives.filter((s) => s.pid === p.id)
          return (
            <div key={p.id}>
              <button
                className="open-project"
                title={'打开 ' + p.name}
                onClick={() => (id >= 0 ? jump(id) : list[0] ? activate(list[0]) : newChat(p.id))}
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
function Profile({ settings, save, close }: ProfileProps) {
  const [name, setName] = useState(settings.name)
  return (
    <Modal title="设置" onClose={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save({ ...settings, name: name.trim() || settings.name })
          close()
        }}
      >
        <label>
          显示名称
          <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>外观</label>
        <div className="theme-options">
          {(
            [
              ['light', '浅色', Sun],
              ['dark', '深色', Moon],
              ['auto', '跟随系统', Laptop],
            ] as const
          ).map(([id, n, I]) => (
            <button
              type="button"
              key={id}
              className={settings.theme === id ? 'active' : ''}
              onClick={() => save({ ...settings, theme: id })}
            >
              <I size={16} />
              {n}
            </button>
          ))}
        </div>
        <label>后台提醒</label>
        <div className="theme-options th-options">
          {(
            [
              [true, '在工作间隙提示', Moon],
              [false, '随时显示摘要', Sun],
            ] as const
          ).map(([key, t, Icon]) => (
            <button
              type="button"
              key={t}
              className={(settings.focus !== false) === key ? 'active' : ''}
              onClick={() => save({ ...settings, focus: key })}
            >
              <Icon size={15} />
              {t}
            </button>
          ))}
        </div>
        <p className="th-help">
          {settings.focus === false
            ? '在输入框上方显示待处理摘要，按需收起。'
            : '在发送消息或标记文件已查看后提示。整批任务受阻时，提前提醒一次。'}
        </p>
        <div className="about">
          <strong>Argus · 本地演示</strong>
          <p>仅用示例数据演示对话、权限请求和代码变更。不会执行命令或修改本地仓库。</p>
        </div>
        <div className="actions">
          <button className="btn primary">完成</button>
        </div>
      </form>
    </Modal>
  )
}

function Grip() {
  const [width, resize] = usePersistedState('rightWidth', null)
  useEffect(() => {
    document.documentElement.style.setProperty('--panel-width', width ? width + 'px' : '29.8vw')
  }, [width])
  function adjust(pos: number) {
    resize(Math.round(Math.min(Math.max(354, innerWidth - pos), Math.min(innerWidth * 0.39, 640))))
  }
  return (
    <div
      className="resize-line"
      role="separator"
      aria-orientation="vertical"
      tabIndex={0}
      aria-label="拖动调整文件变更面板宽度，双击重置"
      onDoubleClick={() => resize(null)}
      onPointerDown={(e) => {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId) && e.buttons === 1) adjust(e.clientX)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') resize(null)
        else if (['ArrowLeft', 'ArrowRight'].includes(e.key))
          adjust(e.currentTarget.getBoundingClientRect().left + (e.key === 'ArrowLeft' ? -12 : 20))
      }}
    />
  )
}
function App() {
  const [start] = useState(() => threadRoute(window.location.hash))
  const [projects, setProjects] = usePersistedState('projects', defaultProjects),
    [sessions, setSessions] = usePersistedState('chats', defaultSessions)
  const [bots, setBots] = usePersistedState('bots', defaultBots),
    [models, setModels] = usePersistedState('models', defaultModels)
  const [current, select] = usePersistedState('current', 's0'),
    [settings, save] = usePersistedState('settings', { theme: 'light', name: 'Alex Chen' })
  const [view, setView] = useState(start.view),
    [dialog, setDialog] = useState<Dialog | null>(start.dialog),
    [notice, say] = useState('')
  const [mobile, narrow] = useState(innerWidth < 960),
    [side, sidebar] = useState(innerWidth >= 960)
  const [panel, right] = useState(innerWidth >= 1120 && current === 's0'),
    [focusFile, focus] = useState<{ index: number; t: number } | null>(null),
    [busy, setBusy] = useState<Record<string, boolean>>({})
  const [term, terminal] = useState(false),
    [order, sort] = usePersistedState('order', 'recent')
  const [tray, showTray] = useState(start.tray)
  const [resolutions, resolved] = usePersistedState('thread-answers', {})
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
    if (guardrailsEnabled) {
      const selected = models.find((m) => m.id === target?.modelId)
      if (!target || !scope || !selected || !canSendThread(scope, selected)) {
        toast(target ? '请先在对应会话切换到内部模型，再回来确认' : '找不到原会话，无法确认')
        return false
      }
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
  const project = projects.find((p) => p.id === s?.pid) || projects[0]
  const bot = bots.find((b) => b.id === s?.botId) || bots[0]
  const model =
    models.find((m) => m.id === s?.modelId && m.enabled) ||
    models.find((m) => m.id === bot.modelId && m.enabled) ||
    models.find((m) => m.enabled) ||
    models[0]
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
    if (tray) back()
    setView(name)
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
    select(x.id)
    manage('chat')
    focus(null)
    right(x.id === 's0' && innerWidth >= 1120)
  }
  function newChat(pid = project.id, b = bots[0].id) {
    const id = uid(),
      x: Session = {
        id,
        pid,
        title: '新会话',
        botId: b,
        modelId: bots.find((it) => it.id === b)?.modelId ?? model.id,
        time: '刚刚',
        messages: [],
        mode: '默认权限',
      }
    setSessions((xs) => [x, ...xs])
    activate(x)
  }
  function projectRows(p: Project) {
    const list = actives.filter((x) => x.pid === p.id)
    return list.sort(
      (a, b) =>
        Number(!!b.pinned) - Number(!!a.pinned) ||
        (order === 'recent' ? 0 : a.title.localeCompare(b.title, 'zh-Hans')),
    )
  }
  function send(text: string, files: string[]) {
    const scope = guardrailsEnabled ? threadScope(s, project, files.length > 0) : undefined
    if (scope && !canSendThread(scope, model)) {
      toast('请先切换到可用的内部模型')
      return false
    }
    signal()
    const id = s.id,
      title = s.title === '新会话' ? (text || files[0]).slice(0, 22) : s.title
    const u: Message = { text, role: 'u', files, time: stamp() }
    setSessions((xs) => [
      {
        ...s,
        title,
        messages: [...s.messages, u],
        draft: '',
        time: '刚刚',
        ...(scope && { historyScope: scope, draftScope: undefined }),
      },
      ...xs.filter((x) => x.id !== id),
    ])
    setBusy((o) => ({ ...o, [id]: true }))
    timers.current[id] = window.setTimeout(() => {
      setBusy((o) => ({ ...o, [id]: false }))
      const msg: Message = {
        role: 'a',
        bot: bot.name,
        text: text
          ? answerFor(text, bot, project)
          : '已收到附件名称。演示模式无法读取文件内容，你可以将文字粘贴到输入框。',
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
    ['移至项目', () => setDialog({ type: 'choose', x }), FolderInput],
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
      ['新建会话', () => newChat(p.id), SquarePen],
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
    const shortcuts = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if (e.metaKey || e.ctrlKey) {
        const k = e.key.toLowerCase()
        if (!['k', 'n', 'b', 'j', ','].includes(k)) return
        e.preventDefault()
        if (k === 'k') setDialog({ type: 'search' })
        if (k === 'n') link('modes.html#select')
        if (k === 'b') sidebar(!side)
        if (k === 'j' && s) right(!panel)
        if (k === ',') setDialog({ type: 'settings' })
      } else if (e.key === 'Escape' && !document.querySelector('.menu')) {
        if (tray) back()
        else if (term) terminal(false)
        else if (mobile && side) sidebar(false)
        else if (panel && innerWidth < 1120) right(false)
      }
    }
    addEventListener('keydown', shortcuts)
    addEventListener('resize', resize)
    return () => {
      removeEventListener('keydown', shortcuts)
      removeEventListener('resize', resize)
    }
  })
  const type = dialog?.type
  const p = dialog?.type === 'project' ? dialog.p : undefined
  function openProject(p: Project) {
    const id = historyProject(p.id)
    if (id >= 0) jump(id)
    else setDialog({ type: 'project', p })
  }
  function createSession(p: Project) {
    const id = guardrailsEnabled ? boundProject(p) : historyProject(p.id)
    if (id >= 0) link('modes.html?project=' + id + '#select')
    else newChat(p.id)
  }
  const profile = () => setDialog({ type: 'settings' })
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
        group={view === 'chat' && !tray ? project.name : null}
        openGroup={() => openProject(project)}
        page={
          tray
            ? '待处理'
            : view === 'models'
              ? '模型管理'
              : view === 'chat'
                ? '项目会话'
                : '我的 Bot'
        }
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
                [SquarePen, '新建会话', () => link('modes.html#select'), 'Ctrl N'],
                [Search, '搜索', () => setDialog({ type: 'search' }), 'Ctrl K'],
                [Inbox, '待处理', () => (tray ? back() : openTray()), '', 'inbox'],
                [Bot, '我的 Bot', () => manage('bots'), '', 'bots'],
                [Boxes, 'Agent 中心', () => manage('models'), '', 'models'],
              ] as const
            ).map(([Icon, title, fn, key, v]) => (
              <button
                key={title}
                className={v === (tray ? 'inbox' : view) ? 'current' : ''}
                onClick={fn}
              >
                <Icon size={18} />
                {title}
                {key && <kbd>{key}</kbd>}
                {v === 'inbox' && !!paused.length && <b className="th-count">{paused.length}</b>}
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
                        className={
                          'row ' + (s?.id === row.id && !tray && view === 'chat' ? 'current' : '')
                        }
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
                            ) : (
                              <BIcon
                                provider={
                                  { s1: 'Anthropic', s2: 'Google', s4: 'Anthropic', s5: 'Google' }[
                                    row.id
                                  ] || 'OpenAI'
                                }
                                size={15}
                              />
                            )}
                          </span>
                          <span className="ellipsis">{row.title}</span>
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
                      .filter((i) => i.p === historyProject(p.id))
                      .map((r) => (
                        <OneThread key={r.id} r={r} />
                      ))}
                    <HistoryRow p={historyProject(p.id)} source={source} />
                    {!projectRows(p).length && (
                      <button className="empty-row" onClick={() => newChat(p.id)}>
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
              <button onClick={profile}>
                <span className="avatar" />
                <strong className="ellipsis">{settings.name}</strong>
              </button>
              <IBtn icon={Settings} title="设置" onClick={profile} size={18} />
            </div>
          </div>
        </aside>
      )}
      <div className="th-work">
        {view !== 'chat' ? (
          <Manager
            key={view}
            {...{ bots, models, setBots, setModels, toast }}
            onBack={() => manage('chat')}
          />
        ) : (
          <div className="main">
            <section className="talk">
              <header className="topbar">
                {!side && (
                  <IBtn
                    icon={PanelLeft}
                    title="展开侧边栏"
                    size={18}
                    onClick={() => sidebar(true)}
                  />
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
                      items={bItems(project.branch || 'main')}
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
                        title={panel ? '隐藏变更' : '查看变更'}
                        className={panel ? 'accent' : ''}
                        size={18}
                        onClick={() => right(!panel)}
                      />
                      <Menu
                        label="更多操作"
                        className="icon-btn"
                        align="right"
                        items={[
                          ['新建会话', () => newChat(), SquarePen],
                          ['查看会话信息', () => setDialog({ type: 'info' }), CircleHelp],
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
                    !term &&
                    paused.length > 0 &&
                    !hushed &&
                    (checkpoint === current || settings.focus === false) ? (
                      <Checkpoint pending={paused} open={openTray} later={dismiss} />
                    ) : null
                  }
                  busy={busy[s.id]}
                />
              ) : (
                <div className="no-chat">
                  <MessageCircle size={32} />
                  <h2>开始新的会话</h2>
                  <button className="btn primary" onClick={() => newChat()}>
                    新建会话
                  </button>
                </div>
              )}
              {term && s && <TerminalPanel project={project} close={() => terminal(false)} />}
            </section>
            {panel && s && (
              <>
                <button
                  className="changes-veil"
                  aria-label="收起变更"
                  onClick={() => right(false)}
                />
                <div className="panel-host">
                  <Grip />
                  <Changes
                    key={s.id}
                    session={s}
                    focusFile={focusFile}
                    signal={signal}
                    toast={toast}
                    onUpdate={update}
                    onClose={() => right(false)}
                  />
                </div>
              </>
            )}
          </div>
        )}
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
          {...{ projects, actives, close, setDialog, newChat, activate }}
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
              newChat(id)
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
      {type === 'settings' && <Profile {...{ settings, save, close }} />}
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
            ['Bot', bot.name],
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
        </form>
      </div>
    </div>
  )
}
const root = document.getElementById('root')
if (root) createRoot(root).render(<App />)
