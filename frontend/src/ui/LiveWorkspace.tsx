import { ReuseHint, referenceNote, type DraftLinks } from './ReuseHint.js'
import { ProjectAssistant, useHelperBadges } from './ProjectAssistant.js'
import { useDirectory } from '../client/directory.js'
import { codexReply } from '../client/codexReply.js'
import { ReferenceInput } from './ReferenceInput.js'
import type { ToolReference } from '../client/extensions.js'
import { ConversationScene } from './ScenePicker.js'
import { useAttention } from './useAttention.js'
import { ModelControl, autoChoice } from './ModelControl.js'
import { QueueTray } from './QueueTray.js'
import {
  ExecutionStrip,
  Usage,
  TurnSteps,
  CommandApproval,
  commandApproval,
} from './ExecutionStrip.js'
import { usePageDiagnostics } from './usePageDiagnostics.js'
import { useLiveTranscript } from './LiveTranscript.js'
import { UserMessage, ReplyActions } from './Transcript.js'
import { Sun, Moon } from 'lucide-react'
import { InCaption } from './WindowSlots.js'
import {
  Ellipsis,
  Unplug,
  RefreshCw,
  Link2Off,
  Settings,
  FolderGit2,
  CircleCheck,
  LoaderCircle,
  ShieldAlert,
} from 'lucide-react'
import { SessionAccessPicker } from './SessionAccess.js'
import { accessLabel, resolveDraftAccess } from '../client/access.js'
import { useBoards } from './Boards.js'
import { liveBoards } from '../client/boards.js'
import { DraftActions, useComposerDraft } from './ComposerDraft.js'
import { useUnreadReplies } from './useUnreadReplies.js'
import { ArchiveFeedback } from './ArchiveFeedback.js'
import { QuestionTimeline } from './QuestionTimeline.js'

import { useAttachments, encodeFiles, SentContent } from './LiveAttachments.js'
import { Speaker, ToolTrace } from './MessageParts.js'
import { History, Files, Gauge } from 'lucide-react'
import { DispatchSummary, legacyCard } from './DispatchSummary.js'
import { LiveSettings } from './LiveSettings.js'
import { LiveReply, CodePreview, type CodePage } from './LiveReply.js'
import { DetachDialog, type NativeLink } from './NativeLinks.js'
import { ArchiveSpace } from './ArchiveSpace.js'
import { LiveWheel } from './LiveWheel.js'
import { AgentHistory, type AgentSettings } from './AgentHistory.js'
import { host } from '../client/projectBots.js'
import { routing, type Pool } from './LiveModels.js'
import { ProjectBots } from './ProjectBots.js'
import { ExecutionHistory } from './ExecutionHistory.js'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUp, FolderOpen, GitBranch, Plug, Square, Zap } from 'lucide-react'
import { livePort, type LiveProject, type LiveSession, type Intent } from '../client/live.js'
import { DesktopFrame, type Controls } from './Controls.js'

import { usable, useInstallation } from '../client/capabilities.js'
import { NewProject, SearchCatalog, ManageProjects, SessionActions } from './LiveCatalog.js'
import { enterToSend } from './enterToSend.js'
import { Dropdown } from './Dropdown.js'
import { ProjectIcon, Welcome } from './Workspace.js'
import { useSubscriptions } from '../client/subscriptions.js'
import { SyncPicker } from './SyncPicker.js'
import { LiveProjectPage, RemoveProjectDialog } from './LiveProjectPage.js'
import { ProjectForm } from './LiveCatalog.js'
import { LiveProjects } from './LiveProjects.js'
import { DraftHeader } from './Workspace.js'
import { ModelUsage } from './ModelUsage.js'
import { IsolationChoice } from './Allocation.js'
import { Dialog } from './Controls.js'
import type { Preferences } from '../contracts/local.js'
import { resolveDecision, type LiveDecision } from '../client/live.js'
import { AnswerReceipt, LiveDecisionCard, DecisionInbox, type Choices } from './LiveDecision.js'

import { ChangeApproval, ChangeReview } from './LiveChange.js'
import './live.css'
import './scrollbars.css'
import './workbench-update.css'

const label: Record<string, string> = {
  waiting_model: '等待空闲模型',
  delivering: '交付中',
  testing: '运行测试',
  review: '等待确认',
  applying: '写入中',
  connecting: '正在连接',
  offline: '',
  ready: '已连接',
  starting: '正在发送',
  running: '运行中',
  stopping: '正在停止',
  recorded: '已记录',
  unconfirmed: '未确认，可改用排队',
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
    catalog: false,
    project: '',
    session: '',
    drafts: new Map<string, string>(),
    files: new Map<string, File[]>(),
    references: new Map<string, ToolReference[]>(),
    choices: {} as Choices,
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
  const dark =
    theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme:dark)').matches)
  const [data, setData] = useState<Awaited<ReturnType<typeof livePort.snapshot>>>()
  const update = useCallback((next: Awaited<ReturnType<typeof livePort.snapshot>>) => {
    setData((old) => (old && old.Seq > next.Seq ? old : next))
  }, [])
  const [id, select] = useState(memory.session)
  const [removal, removeProject] = useState<LiveProject>()
  const [pa, setPA] = useState(''),
    [paFrom, fromPA] = useState(''),
    [editingPA, editPA] = useState(false)
  const helperMemory = useRef(new Map<string, { text: string; top: number }>()).current
  function leaveHelper() {
    setPA('')
    fromPA('')
    editPA(false)
  }
  const badges = useHelperBadges()
  const [projectID, selectProject] = useState(memory.project)
  const [rulesLoaded, setRulesLoaded] = useState(false)
  const [rules, updateRules] = useState<
    {
      Title: string
      Directory: string
      Decisions: LiveDecision[]
      BotID: string
      Topic: string
      TopicTitle: string
    }[]
  >([])
  const [epoch, bump] = useState(0)
  useEffect(() => {
    let closed = false,
      timer = 0
    const read = async () => {
      try {
        const items = await host<typeof rules>('BotDecisions')
        if (!closed) setRulesLoaded(true)
        if (!closed)
          updateRules((previous) => (!previous.length && !items.length ? previous : items))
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

  const [botServices,toServices]=useState(false)
  const [dialog, open] = useState<
    | 'create'
    | 'profile'
    | 'space'
    | 'search'
    | 'settings'
    | 'projects'
    | 'inbox'
    | 'missing'
    | { detach: NativeLink }
    | 'occupancy'
    | 'records'
    | ''
  >('')
  const [pool, updatePool] = useState<Pool>({ Models: [], Loads: {}, Recent: [] })
  const [isolatedDrafts, setIsolatedDrafts] = useState<Record<string, boolean>>({})
  const isolated = !!isolatedDrafts[projectID]
  const isolate = (on: boolean) => setIsolatedDrafts((old) => ({ ...old, [projectID]: on }))
  const [requested, chooseModel] = useState('')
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
  }, [dialog, id, data?.Seq])
  const [botPage, navigateBot] = useState<{ project?: string; name?: string }>({})
  const [catalog, showCatalog] = useState(memory.catalog)
  const [listing] = useState(() => ({
    queries: new Map<string, string>(),
    positions: new Map<string, number>(),
  }))
  function overview(pid: string) {
    pick(pid)
    wb.leave()
    showCatalog(true)
  }
  const [botTarget, setBotTarget] = useState<import('./BotBoard.js').BotNavigation>()
  const [botEntry, enterBots] = useState(0)
  const [bots, showBots] = useState(false)
  const [inboxTarget, targetInbox] = useState('')
  const [collapsed, collapse] = useState(false)
  const key = projectID + '/' + id
  const [busy, lock] = useState(false)
  const [error, report] = useState('')
  const [failure, fail] = useState(false)
  const [, refreshRefs] = useState(0)
  if (!memory.references.has(key)) memory.references.set(key, [])
  const refs = memory.references.get(key)!
  const hasCommand = refs.some((r) => r.Kind === 'command')
  const draft = useComposerDraft(drafts, key)
  const input = useRef<HTMLTextAreaElement>(null)
  const reader = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const sending = useRef(false)
  const [checkingKey, checkConversation] = useState('')
  const [sendStage, setSendStage] = useState('')
  const stageCommand = useRef('')
  useEffect(() => {
    const labels: Record<string, string> = {
      check: '正在核对会话与目录…',
      history: '正在检查新消息…',
      restore: '正在恢复连接…',
      submit: '正在发送消息…',
    }
    const off = window.wails?.Events?.On('argus:send-stage', ({ data }) => {
      const item = Array.isArray(data) ? data[0] : data
      if (!item || !stageCommand.current || item.command !== stageCommand.current) return
      const label = labels[item.stage]
      if (label) setSendStage(label)
    })
    return () => off?.()
  }, [])
  const [recovering, recover] = useState(false)
  useLayoutEffect(() => livePort.subscribe(update, () => fail(true), id), [id, update])
  const sessions = data?.Sessions ?? []
  const session = sessions.find((s) => s.ID === id)
  // A just-created session can be selected before its first snapshot arrives.
  const visibleSession = useRef('')
  useEffect(() => {
    if (id && visibleSession.current === id && !session) {
      memory.session = ''
      select('')
    }
    visibleSession.current = session?.ID ?? ''
  }, [id, session, memory])
  const projects = data?.Projects ?? []
  const wb = useBoards({
    navigateBot: (target) => {
      wb.leave()
      open('')
      showCatalog(false)
      setBotTarget(target)
      enterBots((k) => k + 1)
      leaveHelper()
      showBots(true)
    },
    decisions: rules.flatMap((r) =>
      r.Decisions.filter((d) => d.State === 'pending').map((d) => ({
        BotID: r.BotID,
        Topic: r.Topic,
        Title: r.TopicTitle || r.Title,
        Summary: r.Title,
        Key: 'rule/' + d.ID,
        Decision: d.ID,
      })),
    ),
    inbox: (request) => {
      targetInbox(request || '')
      open('inbox')
    },
    port: liveBoards,
    disabled: busy || failure,
    enter: () => {
      leaveHelper()
      save()
      open('')
      inspect('')
      readCode(undefined)
      showCatalog(false)
      showBots(false)
    },
    prepareArchive: async (c, board) => {
      const id = c.Session || (c.Index && (await host<string>('OpenIndexed', c.Index)))
      if (!id) throw Error('会话不可用，仍可取消关联')
      const snap = await livePort.snapshot()
      const target = snap.Sessions.find((v) => v.ID === id && !v.Archived && !v.Detached)
      if (!target) throw Error('请先核对原会话状态，仍可取消关联')
      return {
        block: target.ArchiveBlock,
        scope: target.LocalArchiveReason
          ? target.LocalArchiveReason + '，仅在 Argus 归档'
          : '将在 Argus 和 Codex 中同时归档',
        localOption: target.LocalOption,
        apply: async (local) => {
          await host(
            'ArchiveBoardSession',
            board.ID,
            board.Revision,
            id,
            target.Seq,
            local ? '仅在 Argus 归档' : target.LocalArchiveReason || '',
          )
        },
      }
    },
    visit: async (c) => {
      let sessionID = c.Session,
        all = sessions
      if (!sessionID && c.Index) {
        sessionID = await host<string>('OpenIndexed', c.Index)
        const next = await livePort.snapshot()
        update(next)
        all = next.Sessions
      }
      const target = all.find((a) => a.ID === sessionID && !a.Archived && !a.Detached)
      if (!target) throw Error('请先核对原会话的可用状态')
      return () => pick(target.ProjectID, target.ID, true)
    },
  })
  const sync = useSubscriptions(
    projectID,
    update,
    overview,
    pick,
    JSON.stringify([projectID, id, catalog, bots, botPage, dialog, wb.page?.id]),
  )
  const paProject = projects.find((p) => p.ID === pa && badges[pa])
  useEffect(() => {
    if (pa && !badges[pa]) leaveHelper()
  }, [pa, badges])
  const project = projects.find((p) => p.ID === projectID)
  const local = projects.find((p) => p.Directory === data?.Directory)
  async function openDefaultDirectory() {
    if (busy) return
    if (local && !local.Hidden) {
      pick(local.ID)
      return
    }
    lock(true)
    report('')
    try {
      const pid = await host<string>('UseDefaultProject')
      update(await livePort.snapshot())
      pick(pid)
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  const unread = useUnreadReplies(
    data?.Sessions,
    paProject || wb.page || bots || catalog || dialog ? '' : id,
  )
  useAttention(unread.size, data, rulesLoaded ? rules : undefined, (request) => {
    targetInbox(request)
    open('inbox')
  })
  const requestedWarm = useRef('')
  // Preparing is tied to explicit navigation, never startup, polling or a
  // change of state such as the user's manual Disconnect.
  useEffect(() => {
    if (paProject || !id || requestedWarm.current !== id || !session || bots || catalog || wb.page)
      return
    if (
      session.State !== 'offline' ||
      !session.Namespace ||
      session.Installation.Agent !== 'codex'
    ) {
      requestedWarm.current = ''
      return
    }
    const timer = window.setTimeout(() => {
      requestedWarm.current = ''
      if (!sending.current && !document.hidden)
        void host('PrepareConversation', id, session.Seq).catch(() => {})
    }, 180)
    return () => window.clearTimeout(timer)
  }, [id, session?.Seq, bots, catalog, pa, wb.page?.id])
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
  const registry = useDirectory()
  const programNames = registry.labels
  const [channels, setChannels] = useState<string[]>()
  const scanWorkers = (!session || bots) && dialog !== 'settings' && dialog !== 'profile'
  useEffect(() => {
    let live = true
    setChannels(undefined)
    if (scanWorkers)
      void host<{ Agent: string }[]>('ConversationPrograms')
        .then((list) => {
          if (live) setChannels(list.map((i) => i.Agent))
        })
        .catch(() => {
          if (live) setChannels([])
        })
    return () => {
      live = false
    }
  }, [scanWorkers, preferences])
  const draftChannel = (id: string) => registry.draftChannel(id, channels ?? [])
  const agentId = session ? session.Installation?.Agent || 'codex' : draftChannel(selected)
  const isOpen = agentId !== 'codex'
  const agentLabel = session ? programNames[agentId] || agentId : registry.draftLabel(agentId)
  // Settings and new sessions discover current installations. Existing sessions
  // always use a separate probe bound to the executable of the original thread.
  const codex = useInstallation(
    'codex',
    '',
    bots || catalog || !session || dialog === 'settings' || dialog === 'profile',
  )
  const codexPrograms =
    preferences.Products?.codex?.Disconnected || codex.loading
      ? []
      : codex.list.filter(usable).map((i) => i.Path)
  const openCode = useInstallation(
    'opencode',
    '',
    (!session && agentId === 'opencode') || dialog === 'settings' || dialog === 'profile',
  )
  const native = useInstallation(
    agentId,
    session?.Program,
    session
      ? offline ||
          (agentId === 'codex' &&
            !session.TaskID &&
            !!session.Program &&
            (!session.Installation.Reasoning || !!session.Installation.ModelIssue))
      : isOpen && agentId !== 'opencode' && dialog !== 'settings' && dialog !== 'profile',
  )
  const probe = session ? native : !isOpen ? codex : agentId === 'opencode' ? openCode : native
  const installation =
    session &&
    (!offline ||
      (session.Installation.SessionModels &&
        probe.info?.Protocol === session.Installation.Protocol &&
        probe.info?.Path === session.Program))
      ? session.Installation
      : probe.info
  const product = registry.product(agentId)
  const profile = preferences.Products?.[product] || {}
  const choicesForProduct = [
    ...new Set([
      ...(installation?.Models || []),
      ...(installation?.DefaultModel ? [installation.DefaultModel] : []),
      ...Object.keys(profile.Extra || {}).sort(),
      ...(product === 'codex'
        ? pool.Models
        : product === 'opencode' && preferences.OpenModel
          ? [preferences.OpenModel]
          : []),
    ]),
  ].filter((m) => !profile.Disabled?.includes(m))
  const currentAvailable =
    !!installation &&
    installation.Agent === agentId &&
    !probe.loading &&
    usable(installation) &&
    !profile.Disconnected &&
    (product !== 'opencode' || (!!channels && choicesForProduct.length > 0))
  const availableAgents = registry.channels
    .map((c) => c.ChannelID)
    .filter((channel) => draftChannel(channel) === channel)
    .filter((channel) =>
      channel === agentId
        ? currentAvailable
        : channel === 'codex'
          ? codexPrograms.length > 0
          : channels?.includes(channel),
    )
  const preferredDraft = preferred.map(draftChannel)
  const agentHint =
    probe.loading || (!channels && !availableAgents.length)
      ? '检测中…'
      : availableAgents.length
        ? '请重新选择执行者'
        : '请前往设置 → Agent 与模型接入'
  const route = routing(pool, product, choicesForProduct, profile, preferences.OpenModel)
  const fixed = [
    profile.Default,
    installation?.DefaultModel,
    product === 'opencode' ? preferences.OpenModel : '',
    choicesForProduct[0],
  ].find((m) => m && choicesForProduct.includes(m))
  const model =
    choicesForProduct.length === 1 && requested !== 'auto'
      ? choicesForProduct[0]!
      : (requested === 'auto' && route.models.length) || choicesForProduct.includes(requested)
        ? requested
        : preferences.ModelMode === 'fixed' || !route.models.length
          ? fixed || 'default'
          : 'auto'
  const program = session?.Program || installation?.Path || ''
  const [assistantLinks, attachLinks] = useState<DraftLinks>()
  const rev = badges[projectID]?.Revision || 0
  const linkScope = JSON.stringify([key, rev, agentId, program, model])
  const currentLinks = assistantLinks?.scope === linkScope ? assistantLinks : undefined
  useEffect(() => {
    attachLinks(undefined)
  }, [linkScope])
  const features = installation?.Features
  const accessKey = JSON.stringify([key, agentId, program, isolated, catalog, bots, wb.page?.id])
  const [accessDraft, setAccessDraft] = useState({ key: '', override: false, mode: '' })
  const draftAccess = resolveDraftAccess({
    agent: agentId,
    installation: !id && !probe.loading ? installation : undefined,
    savedDefault: profile.DefaultAccess,
    override: !id && accessDraft.key === accessKey && accessDraft.override,
    overrideMode: accessDraft.mode,
  })
  const draftMode = !id ? draftAccess.effective : ''
  const unsupportedAccessNotice =
    !id && draftAccess.unsupported && profile.DefaultAccess
      ? '当前安装的 ' +
        agentLabel +
        ' 不支持已保存的默认权限「' +
        accessLabel(agentId, profile.DefaultAccess) +
        '」，本次将使用原生默认权限。' +
        (installation?.AccessIssue ? installation.AccessIssue + '。' : '')
      : ''
  useEffect(() => setAccessDraft({ key: '', override: false, mode: '' }), [accessKey])
  async function changeAccess(mode: string) {
    if (busy || sending.current) return
    if (!session) {
      const normalized = mode === 'native' || (mode === 'default' && agentId !== 'agy') ? '' : mode
      if (!normalized) {
        if (draftAccess.savedValid)
          setAccessDraft({ key: accessKey, override: true, mode: 'native' })
        else setAccessDraft({ key: '', override: false, mode: '' })
      } else if (draftAccess.savedValid && normalized === (profile.DefaultAccess || '')) {
        setAccessDraft({ key: '', override: false, mode: '' })
      } else {
        setAccessDraft({ key: accessKey, override: true, mode: normalized })
      }
      return
    }
    lock(true)
    report('')
    try {
      await livePort.setAccess(session.ID, session.Seq, mode)
      const next = await livePort.snapshot()
      update(next)
      const actual = next.Sessions.find((s) => s.ID === session.ID)?.Access
      if (
        mode === 'default' &&
        latest.current === session.ID &&
        actual?.Sandbox === 'dangerFullAccess' &&
        actual.Approval === 'never'
      ) {
        report('当前项目的原生默认策略为完全权限。')
      }
    } catch (e) {
      if (latest.current === session.ID) report(String(e))
    } finally {
      lock(false)
    }
  }
  const deleted = session?.NativeState === 'deleted'
  const sessionNotice = session?.Notice || ''
  const routine =
    offline &&
    ['已加载本地历史，请恢复连接后继续', '连接已关闭，历史已保留', '连接已关闭'].includes(
      sessionNotice,
    )
  const nativeNotice =
    offline && !session?.Archived && session?.NativeState === 'archived'
      ? '已在 Codex 归档，请先在 Codex 取消归档'
      : offline && deleted
        ? '原会话已删除，仅可查看'
        : session?.Imported && !session.Namespace
          ? '只读副本'
          : ''
  const canResume =
    !deleted &&
    (isOpen || !!session?.Thread) &&
    !session?.Archived &&
    (!session?.Imported || !!session?.Namespace) &&
    project?.Available &&
    !!features?.Resume &&
    !probe.loading &&
    !!installation?.Version
  const unavailable =
    offline &&
    !deleted &&
    !session?.Archived &&
    (!session?.Imported || !!session?.Namespace) &&
    !probe.loading &&
    !canResume
      ? probe.error || installation?.Reason || '当前安装无法恢复原线程，本地历史仍可查看。'
      : ''
  const alert =
    error || unsupportedAccessNotice || nativeNotice || (!routine && sessionNotice) || unavailable
  const directory = session?.Directory || project?.Directory || ''
  const state = session?.State ?? ''
  const queue = session?.Queue ?? []
  const active = state === 'running'
  const reviewExecution =
    session?.HandoffReview &&
    session.Messages?.find((message) => message.ID === session.HandoffReview)?.ExecutionID
  const summarizing = !!reviewExecution && reviewExecution === session?.ExecutionID
  const reviewReady =
    !!reviewExecution &&
    state === 'ready' &&
    session?.LatestCompleted &&
    session.LatestReply === reviewExecution
  const queueing = (active && !!features?.Queue) || state === 'starting' || queue.length > 0
  const unconfirmed = !!session?.SummaryOnly || busyItem(session)
  const ready = state === 'ready'
  const [notes, setNotes] = useState(memory.notes)
  const [side, inspect] = useState('')
  const [wide, enlarge] = useState(false)
  const [viewed, mark] = useState(new Set<string>())
  const change = session?.Changes?.at(-1)
  const [code, readCode] = useState<CodePage>()
  const latest = useRef(id)
  latest.current = id
  const visit = useCallback(
    (path: string) => {
      host<CodePage>('OpenReference', id, path)
        .then((page) => {
          if (!page.External && latest.current === id) {
            readCode(page)
            enlarge(false)
          }
        })
        .catch((e) => report(String(e)))
    },
    [id],
  )
  const reviewing = session?.Changes?.find((x) => x.CommandID === side)
  const attachments = useAttachments(memory.files, key, busy, report)
  const restoreOnSend =
    (offline || (session?.State === 'connecting' && session.Namespace && agentId === 'codex')) &&
    canResume &&
    !!session?.Thread &&
    !session.PendingNative &&
    !session.Archived &&
    !queue.length &&
    !unconfirmed &&
    !session.Decisions?.some((d) => d.State === 'pending' && d.Blocking) &&
    (!session.NativeState || session.NativeState === 'available')
  const restoreHint =
    checkingKey === key
      ? sendStage || '正在准备续聊…'
      : recovering
        ? '正在恢复连接…'
        : alert ||
          (restoreOnSend
            ? '当前为本地历史，发送消息时将自动恢复连接。'
            : offline && (unconfirmed || session?.PendingNative || queue.length)
              ? '请先核对待处理消息和队列，未自动发送。'
              : '')
  const activeBranch =
    session?.Isolated && session.Cleaned
      ? '工作树已清理'
      : session?.Isolated && !session.Workspace
        ? '工作树未创建'
        : session?.TaskBranch || project?.Branch
  const isolationReason = !project?.Available
    ? '请选择可用的本地项目。'
    : !project.Branch
      ? '需要已检出分支的 Git 项目。'
      : probe.loading
        ? '正在检测工作区能力…'
        : profile.Disconnected || !program
          ? '请先连接本机 Agent。'
          : !features?.Worktree
            ? agentLabel + ' 当前连接不支持受控修改与验证。'
            : ''
  const isolationBlocked = !id && isolated && !!isolationReason
  const planning = change?.State === 'planning' && change.ExecutionID === session?.ExecutionID
  const canSend =
    !isolationBlocked &&
    !busy &&
    !!project?.Available &&
    !failure &&
    (id
      ? !!session && ((!offline && (queueing || (ready && !unconfirmed))) || restoreOnSend)
      : currentAvailable &&
        !!program &&
        !!directory &&
        !probe.loading &&
        !!features?.Text &&
        !!features.ReadOnly)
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
      else if (paFrom && badges[paFrom] && d.SessionID === id) {
        sending.current = false
        openHelper(paFrom)
      } else input.current?.focus({ preventScroll: true })
    } catch (e) {
      report(e instanceof Error ? e.message : '请核对此次决定的送达状态')
    } finally {
      lock(false)
      sending.current = false
    }
  }
  function renderDecision(d: LiveDecision, later?: () => void) {
    if(d.Kind==='botExecution'){
      const source=rules.find(r=>r.Decisions.some(row=>row.ID===d.ID))
      return source&&<div className="bot-plan"><h2>{d.Questions[0]?.Question}</h2><p>请在原对话中核对接收方和授权范围。</p><button className="primary" onClick={()=>{
        wb.leave();open('');showCatalog(false);leaveHelper()
        setBotTarget({bot:source.BotID,topic:source.Topic,batch:d.SessionID,task:d.ID.startsWith('once-')?'':d.ExecutionID})
        enterBots(k=>k+1);showBots(true)
      }}>前往核对</button></div>
    }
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
  const queueOnly =
    agentId === 'agy' &&
    (!!session?.Namespace ||
      !!session?.Messages?.some((m) => m.Turn === session.Turn && m.Role === 'guide'))
  const canGuide =
    !planning &&
    !pending?.Blocking &&
    !!features?.Steer &&
    !busy &&
    active &&
    !unconfirmed &&
    !failure
  const messages = session?.Messages ?? []
  const historySlice = useLiveTranscript(id, messages, reader, follow)
  usePageDiagnostics(id, sessions, historySlice.offset)
  function putInDraft(text: string) {
    const current = draft.read()
    draft.set(current ? current + '\n' + text : text)
    requestAnimationFrame(() => input.current?.focus())
  }
  const connected = !!features?.Text && !!features?.ReadOnly && (!!id || currentAvailable)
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
    if (!showing || paProject || bots || wb.page) return
    const pos = memory.positions.get(key)
    follow.current = pos?.follow ?? true
    if (reader.current)
      reader.current.scrollTop = pos && !pos.follow ? pos.scroll : reader.current.scrollHeight
    const el = input.current
    if (!el) return
    el.focus({ preventScroll: true })
    el.setSelectionRange(pos?.start ?? el.value.length, pos?.end ?? el.value.length, pos?.direction)
    el.scrollTop = pos?.top ?? 0
  }, [key, showing, memory, paProject, bots, catalog, wb.page?.id, session?.SummaryOnly])
  useLayoutEffect(() => {
    const node = reader.current
    if (node && follow.current) node.scrollTop = node.scrollHeight
  }, [data, id])
  function openHelper(pid: string) {
    if (sending.current) return
    save()
    open('')
    inspect('')
    readCode(undefined)
    wb.leave()
    showCatalog(false)
    showBots(false)
    setPA(pid)
    fromPA('')
  }
  function pick(pid: string, sid = '', fromBoard = false) {
    leaveHelper()
    if (!fromBoard) wb.leaveForThread()
    memory.catalog = false
    showCatalog(false)
    if (sending.current) return
    save()
    open('')
    inspect('')
    enlarge(false)
    showBots(false)
    readCode(undefined)
    selectThread(pid, sid)
  }
  function selectThread(pid: string, sid: string) {
    memory.project = pid
    requestedWarm.current = sid !== id ? sid : ''
    setAccessDraft({ key: '', override: false, mode: '' })
    memory.session = sid
    selectProject(pid)
    select(sid)
    report('')
    if (pid === projectID && sid === id) input.current?.focus()
  }
  const manage = () => open('projects')
  const settings = () => open('settings')
  const started = useRef<
    { command: string; at: number; feedback?: number; visible?: number } | undefined
  >(undefined)
  useLayoutEffect(() => {
    const timing = session?.Timing,
      start = started.current
    if (!start) return
    const elapsed = () => Math.round(performance.now() - start.at)
    if (checkingKey === key) start.feedback ??= elapsed()
    if (!timing || timing.Command !== start.command) return
    if (
      start.visible === undefined &&
      historySlice.visible.some((m) => m.Role === 'user' && m.ID === start.command)
    ) {
      start.visible = elapsed()
    }
    if (!timing.FirstTextMs) return
    started.current = undefined
    const render = elapsed()
    requestAnimationFrame(() =>
      console.debug('Argus chat (ms)', {
        feedback: start.feedback,
        host: timing.HostMs,
        userRender: start.visible,
        path: timing.CheckPath,
        check: timing.CheckMs,
        prepared: timing.PreparedMs,
        submitted: timing.SubmitMs,
        firstText: timing.FirstTextMs,
        render,
        frame: elapsed(),
      }),
    )
  }, [checkingKey, key, session?.Timing, historySlice.visible])
  const sessionSelection = session?.ModelChoice || (session?.Automatic ? 'auto' : session?.Model)
  const effortModel = session ? sessionSelection : model === 'default' ? fixed : model
  // Older offline snapshots can predate effort discovery. Keep their model list
  // and use the matching installation only as a hint until the session resumes.
  const fresh = probe.info
  const effortCatalog =
    installation &&
    fresh &&
    fresh.Path === installation.Path &&
    fresh.Version === installation.Version &&
    fresh.Protocol === installation.Protocol &&
    fresh.Agent === installation.Agent &&
    (!installation.Reasoning || installation.ModelIssue) &&
    !installation.SessionModels
      ? fresh
      : installation
  const effortReason =
    !session?.TaskID && !profile.Disconnected ? effortCatalog?.ModelIssue || probe.error : undefined
  const offered =
    connected &&
    !session?.TaskID &&
    !effortCatalog?.ModelIssue &&
    effortCatalog?.Features.Effort &&
    effortModel &&
    effortModel !== 'auto'
      ? effortCatalog.Reasoning?.[effortModel]
      : undefined
  const [levels, setLevels] = useState<Record<string, string>>({})
  const profileKey = JSON.stringify([key, agentId, program, effortModel])
  const effort = offered?.includes(levels[profileKey] || '') ? levels[profileKey] : undefined
  const inlineApproval = !!commandApproval(pending)
  async function submit(action: Intent, target = '', value = ''): Promise<boolean> {
    if (sending.current || failure) return false
    const at = performance.now(),
      clientStart = Date.now()
    const include = ['new', 'send', 'enqueue', 'steer'].includes(action)
    const text = draft.read()
    const recordSend = include && text ? draft.feedback.onSent(text) : undefined
    const selectedCommand = refs.find((r) => r.Kind === 'command')
    const message = text.trim()
      ? text
      : selectedCommand
        ? '/' + selectedCommand.Name
        : attachments.files.length
          ? '请查看所附文件。'
          : ''
    if (action === 'steer' && refs.length) {
      report('带引用的消息请使用排队')
      return false
    }
    if (include && (!message || (action !== 'steer' && !canSend))) return false
    const restore = action === 'send' && !!restoreOnSend
    // A ready ZCode desktop thread still has to acquire its native runtime on each turn.
    const awaitDesktop =
      action === 'send' &&
      ready &&
      agentId === 'zcode' &&
      !!session?.Namespace &&
      /[\\/]ZCode\.exe$/i.test(program)
    recover(restore)
    sending.current = true
    lock(true)
    report('')
    try {
      const command = crypto.randomUUID()
      if (action === 'new' || action === 'send') started.current = { command, at }
      if (action === 'send' && (restore || session?.Namespace)) {
        stageCommand.current = command
        checkConversation(key)
        setSendStage('正在准备续聊…')
      }
      const added = action === 'new' && !hasCommand ? currentLinks : undefined
      const next = await livePort.dispatch(
        {
          ID: command,
          AssistantRefs: added
            ? {
                Revision: added.Revision,
                Sources: added.Sources.map(({ Kind, Path, Line, Version }) => ({
                  Kind,
                  Path,
                  Line,
                  Version,
                })),
              }
            : undefined,
          ManualContinuation:
            (action === 'send' && !restore && !draft.fromSuggestion() && !hasCommand) || undefined,
          ClientStartMs: action === 'send' || action === 'new' ? clientStart : undefined,
          References: include && refs.length ? [...refs] : undefined,
          ObservedSeq: session?.Seq,
          ProjectID: projectID,
          Isolated: action === 'new' && isolated,
          Access:
            action === 'new' && draftAccess.commandAccess ? draftAccess.commandAccess : undefined,
          Agent: agentId,
          Model: action === 'new' ? model : '',
          ...(include && action !== 'steer' && effort
            ? { Effort: effort, EffortModel: effortModel }
            : {}),
          Action: action,
          Files:
            include && attachments.files.length ? await encodeFiles(attachments.files) : undefined,
          Session: id,
          Text: include
            ? added
              ? message + '\n\n' + referenceNote(added)
              : message
            : action === 'editQueued'
              ? value
              : '',
          Destination: action === 'moveQueued' ? value : undefined,
          Target: target,
          Turn: session?.Turn ?? '',
          Program: program,
          Directory: directory,
        },
        restore || awaitDesktop,
      )
      if (action === 'new' && effort) {
        const nextKey = JSON.stringify([projectID + '/' + next, agentId, program, effortModel])
        setLevels((old) => ({ ...old, [profileKey]: '', [nextKey]: effort }))
      }
      if (action === 'new') {
        isolate(false)
        setAccessDraft({ key: '', override: false, mode: '' })
      }
      if (include) {
        recordSend?.()
        refs.splice(0)
        refreshRefs((n) => n + 1)
        attachLinks(undefined)
        draft.set('')
        attachments.clear()
        memory.positions.delete(key)
        follow.current = true
      }
      if (action === 'new') {
        memory.session = next
        select(next)
      }
      return true
    } catch (e) {
      report(e instanceof Error ? e.message : '操作未确认，请先核对会话状态')
      return false
    } finally {
      lock(false)
      recover(false)
      stageCommand.current = ''
      setSendStage('')
      checkConversation('')
      sending.current = false
      requestAnimationFrame(() => input.current?.focus())
    }
  }
  const unavailableModel = !session
    ? ''
    : !session.Thread ||
        (offline && !canResume) ||
        session.Archived ||
        session.Detached ||
        (session.Imported && !session.Namespace) ||
        deleted ||
        session.NativeState === 'archived'
      ? '此会话无法续聊'
      : session.TaskID || !features?.ModelSwitch
        ? '当前执行者不支持在原线程切换模型'
        : (!ready && !offline) ||
            queue.length ||
            session.ExecutionID ||
            pending ||
            unconfirmed ||
            session.PendingNative
          ? '请在执行、排队与待处理请求结束后切换模型'
          : profile.Disconnected || !choicesForProduct.length
            ? '请先在设置中接入 Agent 并启用模型'
            : ''
  async function switchModel(value: string) {
    if (!id) {
      chooseModel(value)
      return
    }
    if (busy || unavailableModel) return
    lock(true)
    report('')
    try {
      await host('SetSessionModel', id, value)
      update(await livePort.snapshot())
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  const guideOnEnter =
    !!session?.SteerOnEnter && canGuide && !queueOnly && !inlineApproval && !refs.length
  const send = () =>
    void submit(
      !id ? 'new' : queueing ? (guideOnEnter && !refs.length ? 'steer' : 'enqueue') : 'send',
    )
  const folder = () => open('create')
  return (
    <DesktopFrame
      assistantBack={paProject ? leaveHelper : undefined}
      boardPage={dialog === 'inbox' || dialog === 'space' ? undefined : wb.page}
      minimize={false}
      reminder={timing === 'always'}
      setReminder={(v) => {
        const when = v ? 'always' : 'gap'
        localStorage.setItem('argus-focus', when)
        setTiming(when)
      }}
      controls={controls}
      search={() => {
        save()
        open('search')
      }}
      collapsed={collapsed}
      busy={busy}
      page={
        dialog === 'space'
          ? '回收空间'
          : dialog === 'inbox'
            ? '待处理'
            : paProject
              ? '项目助手'
              : bots
                ? botPage.name
                  ? '我的 Bot › ' + botPage.name
                  : '我的 Bot'
                : catalog
                  ? '项目会话'
                  : (session?.Title ?? (project ? '新建会话' : '打开项目'))
      }
      project={paProject?.Name ?? (bots ? botPage.project : project?.Name)}
      toggle={() => collapse(!collapsed)}
      pick={manage}
      overview={() =>
        paProject ? overview(paProject.ID) : project ? overview(project.ID) : manage()
      }
      setup={false}
      switchMode={() => {
        save()
        leave()
      }}
      live
    >
      <div className="body">
        {wb.modal}
        <ArchiveFeedback sessions={sessions} />
        <LiveProjects
          rail={{ badges, active: pa, open: openHelper }}
          remove={removeProject}
          progress={checkingKey === key ? sendStage : undefined}
          compact={collapsed}
          boardRail={wb.rail}
          sync={sync}
          unread={unread}
          section={dialog === 'inbox' ? 'inbox' : dialog === 'space' ? 'archive' : undefined}
          overview={overview}
          catalog={catalog || !!wb.page}
          botPage={bots}
          pendingProjects={rules.map((r) => r.Directory)}
          profile={() => open('profile')}
          displayName={preferences.DisplayName || '本地用户'}
          space={() => open('space')}
          rules={rules}
          bots={() => {
            wb.leave()
            open('')
            save()
            inspect('')
            readCode(undefined)
            showCatalog(false)
            setBotTarget(undefined)
            enterBots((k) => k + 1)
            leaveHelper()
            showBots(true)
          }}
          inbox={(target) => {
            targetInbox(target || '')
            save()
            open('inbox')
          }}
          projects={projects}
          sessions={sessions}
          project={wb.page || paProject ? undefined : project}
          active={wb.page || paProject ? '' : id}
          busy={busy}
          pick={pick}
          manage={manage}
          settings={settings}
          folder={folder}
        />
        {dialog === 'inbox' && (
          <DecisionInbox
            key={inboxTarget}
            initial={inboxTarget}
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
          <ArchiveSpace
            sync={sync}
            projects={projects}
            sessions={sessions}
            pickSession={pick}
            close={() => open('')}
          />
        )}{' '}
        <ProjectBots
          services={()=>{toServices(true);settings()}} inServices={botServices&&dialog==="settings"}
          entry={botEntry}
          target={botTarget}
          board={wb.fromBot}
          displayName={preferences.DisplayName || '本地用户'}
          navigate={navigateBot}
          space={() => open('space')}
          renderDecision={renderDecision}
          rules={rules.flatMap((r) => r.Decisions)}
          visible={bots}
          projects={projects}
          initial={projectID}
          programs={codexPrograms}
          channels={channels?.filter((id) => registry.supports(id, 'worker')) || []}
          sessions={sessions}
          pick={pick}
          folder={folder}
        />
        {wb.body}
        {paProject && (
          <ProjectAssistant
            key={pa}
            id={pa}
            name={paProject.Name}
            memory={helperMemory}
            settings={() => editPA(true)}
            back={leaveHelper}
            visit={(sid) => {
              pick(pa, sid)
              fromPA(pa)
            }}
          />
        )}
        {paProject && editingPA && (
          <ProjectForm
            project={paProject}
            close={() => editPA(false)}
            created={(pid, snapshot) => {
              update(snapshot)
              editPA(false)
              if (pid !== pa) pick(pid)
            }}
          />
        )}
        {!paProject &&
          !wb.page &&
          !bots &&
          (catalog && project ? (
            <main>
              <div className="work-content">
                <LiveProjectPage
                  projects={projects}
                  sync={sync}
                  key={project.ID}
                  {...listing}
                  busy={busy}
                  project={project}
                  sessions={sessions}
                  pick={pick}
                  rename={manage}
                  remove={() => removeProject(project)}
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
                    agentId={agentId}
                    agentLabel={agentLabel}
                    count={availableAgents.length}
                    connected={connected}
                    agent={settings}
                    pick={() => void sync.folder()}
                    local={() => void openDefaultDirectory()}
                  />
                )}
              </div>
            </main>
          ) : (
            <main className={'conversation ' + (!id ? 'live-draft' : '')}>
              {!code && !reviewing && <ConversationScene />}
              {session && !code && !reviewing && (
                <LiveWheel
                  projectName={project?.Name}
                  key={session.ID}
                  session={session}
                  settings={settings}
                  pick={(sid) => pick(projectID, sid)}
                />
              )}
              {id && (
                <InCaption>
                  <div className="live-bar" data-state={state}>
                    {paFrom && badges[paFrom] ? (
                      <button className="pa-link" onClick={() => openHelper(paFrom)}>
                        ← 返回项目助手
                      </button>
                    ) : (
                      wb.back
                    )}
                    {session && (
                      <SessionActions
                        sync={sync}
                        key={session.ID}
                        s={session}
                        projects={projects}
                        busy={busy}
                      />
                    )}
                    <span
                      data-wait={!!pending}
                      data-running={active}
                      className="caption-state"
                      title={session?.Workspace || directory}
                    >
                      {pending?.Blocking ? (
                        <>
                          <ShieldAlert size={15} />
                          {pending.Permission ? '等待授权' : '等待答复'}
                        </>
                      ) : wb.receipt ? (
                        '等待回执'
                      ) : reviewReady ? (
                        <>
                          <CircleCheck size={15} />
                          摘要待核对
                        </>
                      ) : state === 'ready' ? (
                        <>
                          {!session?.LatestFailed && <CircleCheck size={15} />}
                          {session?.LatestFailed
                            ? '执行失败'
                            : session?.LatestCompleted
                              ? '已完成'
                              : '已连接'}
                        </>
                      ) : (
                        <>
                          {state === 'running' && <LoaderCircle size={15} />}
                          {summarizing && active ? '正在整理摘要' : label[state]}
                        </>
                      )}
                    </span>
                  </div>
                </InCaption>
              )}
              {id && (
                <InCaption tools>
                  <div className="session-controls">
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
                    {session?.Automatic && (
                      <button
                        className="guide icon-action occupancy-trigger"
                        aria-label="模型占用"
                        onClick={() => open('occupancy')}
                      >
                        <Gauge size={16} aria-hidden="true" />
                        <span role="tooltip">模型占用</span>
                      </button>
                    )}
                    {state === 'waiting_model' && (
                      <button
                        className="guide"
                        disabled={busy}
                        onClick={() => void submit('stop', session?.ExecutionID)}
                      >
                        取消排队
                      </button>
                    )}
                    {session?.SourceArchived && (
                      <small>原端已归档，请在原客户端取消归档并同步</small>
                    )}
                    {session?.Archived && !session.SourceArchived && !session.Cleaned && (
                      <small>
                        {session.LocalArchiveReason
                          ? session.LocalArchiveReason + '，仅恢复本地副本'
                          : '同时恢复 Argus 和 Codex'}
                      </small>
                    )}
                    {session?.Archived && !session.SourceArchived && (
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
                    {offline && !session?.Archived && session?.NativeState === 'missing' && (
                      <button className="guide" onClick={() => open('missing')}>
                        确认已在 Codex 删除
                      </button>
                    )}

                    <div className="caption-more">
                      <Dropdown
                        triggerLabel={<Ellipsis size={19} />}
                        placement="floating"
                        label="更多会话操作"
                        heading="会话操作"
                        value=""
                        busy={busy}
                        options={[
                          ...(session?.Namespace && !session.Archived && (offline || ready)
                            ? [
                                {
                                  value: 'refresh',
                                  label: '刷新历史',
                                  icon: <RefreshCw size={15} />,
                                },
                                {
                                  value: 'detach',
                                  label: '解除关联',
                                  disabled: !!queue.length || !!session.PendingNative,
                                  icon: <Link2Off size={15} />,
                                },
                              ]
                            : []),
                          {
                            value: 'theme',
                            label: dark ? '切换到浅色' : '切换到深色',
                            icon: dark ? <Sun size={15} /> : <Moon size={15} />,
                          },
                          { value: 'project', label: '项目管理', icon: <FolderGit2 size={15} /> },
                          { value: 'settings', label: '设置', icon: <Settings size={15} /> },
                          ...(ready
                            ? [
                                {
                                  value: 'close',
                                  label: '断开连接',
                                  disabled: !!failure,
                                  icon: <Unplug size={15} />,
                                },
                              ]
                            : []),
                        ]}
                        select={async (action) => {
                          if (action === 'settings') return open('settings')
                          if (action === 'theme') return setTheme(dark ? 'light' : 'dark')
                          if (action === 'project') return manage()
                          if (action === 'close') return void submit('close')
                          if (action === 'detach' && session) {
                            return open({
                              detach: {
                                ID: session.ID,
                                Title: session.Title,
                                Agent: session.Installation.Agent,
                                Project: session.Directory,
                              },
                            })
                          }
                          lock(true)
                          report('')
                          try {
                            if (action === 'refresh') await host('RefreshNative', id)
                          } catch (e) {
                            report(String(e))
                          } finally {
                            lock(false)
                          }
                        }}
                      />
                    </div>
                  </div>
                </InCaption>
              )}
              {id && (
                <div className="reading-area">
                  <div className="live-reader" ref={reader}>
                    <div className="live-stream">
                      {session?.Coverage === 'partial' && (
                        <small className="history-coverage">
                          已关联原会话 · 可续聊，较早消息未展示
                        </small>
                      )}
                      {session?.SummaryOnly && <small role="status">正在读取对话…</small>}
                      {historySlice.earlier}
                      {historySlice.visible.map((m, relative) => {
                        const index = relative + historySlice.offset
                        const sameTool = (n: typeof m | undefined) =>
                          n?.Role === 'tool' &&
                          n.Turn === m.Turn &&
                          n.ExecutionID === m.ExecutionID &&
                          n.State !== 'unknown'
                        if (sameTool(m) && sameTool(messages[index - 1])) return null
                        const extra: string[] = []
                        if (sameTool(m))
                          for (let j = index + 1; sameTool(messages[j]); j++)
                            extra.push(messages[j]!.Text)
                        const afterTools =
                          m.Role === 'assistant' &&
                          messages[index - 1]?.Role === 'tool' &&
                          messages[index - 1]?.Turn === m.Turn &&
                          messages[index - 1]?.ExecutionID === m.ExecutionID
                        const prompt =
                          m.Role === 'assistant' && index === messages.length - 1
                            ? messages[historySlice.turns.at(-1) ?? -1]
                            : undefined
                        const assignment =
                          m.Assignment ??
                          (index === 0 && session?.TaskID && m.Role === 'user'
                            ? legacyCard(m.Text)
                            : undefined)
                        if (assignment)
                          return (
                            <div key={m.ID} data-question={m.Role === 'user' ? m.ID : undefined}>
                              <DispatchSummary card={assignment} text={m.Text} />
                            </div>
                          )
                        const answers = codexReply(agentId, m)
                        return m.Role === 'answer' ? (
                          <AnswerReceipt
                            key={m.ID}
                            d={session!.Decisions!.find((d) => d.ID === m.ID)!}
                          />
                        ) : (
                          <section
                            key={m.ID}
                            data-role={m.Role}
                            data-question={m.Role === 'user' ? m.ID : undefined}
                          >
                            {m.GoalReview && <div className="pa-origin">主控复核 · 自动补充</div>}
                            {m.AssistantOrigin && (
                              <div className="pa-origin">项目助手 · 经你确认</div>
                            )}
                            {(m.Role === 'assistant' && !afterTools) || m.Role === 'tool' ? (
                              <Speaker
                                received={m.ReceivedAt}
                                id={agentId}
                                name={agentLabel}
                                model={
                                  m.Model ||
                                  (m.Role === 'tool' &&
                                  messages[index + 1 + extra.length]?.Turn === m.Turn &&
                                  messages[index + 1 + extra.length]?.Role === 'assistant'
                                    ? messages[index + 1 + extra.length]?.Model
                                    : '') ||
                                  ''
                                }
                              />
                            ) : m.Role === 'result' ? (
                              <div>执行结果</div>
                            ) : null}
                            {m.Role === 'tool' ? (
                              <ToolTrace text={m.Text} more={extra} />
                            ) : m.Role === 'user' || m.Role === 'guide' ? (
                              <UserMessage
                                text={
                                  answers
                                    ?.map(({ question, answer }) => question + '\n' + answer)
                                    .join('\n\n') ?? m.Text
                                }
                                structured={!!answers}
                                edit={answers ? undefined : () => putInDraft(m.Text)}
                              >
                                {m.Role === 'guide' && (
                                  <small>
                                    <Zap size={14} />
                                    立即引导
                                  </small>
                                )}
                                <SentContent
                                  session={id}
                                  item={m}
                                  visit={visit}
                                  answers={answers}
                                />
                                {m.State !== 'recorded' && label[m.State] && (
                                  <small>{label[m.State]}</small>
                                )}
                              </UserMessage>
                            ) : m.Role === 'assistant' &&
                              !(planning && m.ExecutionID === change.ExecutionID) ? (
                              <>
                                <LiveReply
                                  text={m.Text}
                                  visit={visit}
                                  streaming={m.State === 'streaming'}
                                />
                                {agentId === 'agy' && m.State === 'partial' && (
                                  <small className="partial-reply">
                                    回复未完成 · 已保留部分输出，请核对工具执行结果后再继续
                                  </small>
                                )}
                                {m.Text &&
                                  m.State !== 'streaming' &&
                                  !(active && index === messages.length - 1) && (
                                    <ReplyActions
                                      elapsed={m.ElapsedMs}
                                      text={m.Text}
                                      reuse={
                                        prompt?.Text && !codexReply(agentId, prompt)
                                          ? () => putInDraft(prompt.Text)
                                          : undefined
                                      }
                                    />
                                  )}
                              </>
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
                      {historySlice.later}
                      {active && !!session?.Steps?.length && <TurnSteps steps={session.Steps} />}
                      {inlineApproval && pending && (
                        <CommandApproval
                          key={pending.ID}
                          d={pending}
                          agent={agentLabel}
                          busy={busy || failure}
                          respond={answer}
                        />
                      )}
                      {wb.receipt && !pending && (
                        <div className="wb-sending" role="status">
                          已提交选择，正在等待 {agentLabel} 继续执行…
                        </div>
                      )}
                    </div>
                  </div>
                  <QuestionTimeline
                    agent={agentId}
                    key={id}
                    reader={reader}
                    follow={follow}
                    messages={messages}
                    turns={historySlice.turns}
                    hidden={historySlice.hidden}
                    reveal={historySlice.reveal}
                    newer={historySlice.newer}
                    latest={historySlice.latest}
                  />
                </div>
              )}
              <div className={id ? 'write-space' : 'draft'}>
                {!id && (
                  <>
                    <DraftHeader agent={agentLabel} fill={putInDraft}>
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
                {!id && installation?.ModelIssue && (
                  <div className="live-alert" role="status">
                    {installation.ModelIssue}{' '}
                    <button
                      type="button"
                      className="guide"
                      disabled={probe.loading}
                      onClick={() => void probe.scan(true)}
                    >
                      {probe.loading ? '重新检测中…' : '重试模型检测'}
                    </button>
                  </div>
                )}
                {(restoreHint || failure) && (
                  <div role="status" className="live-alert">
                    {failure ? '无法读取真实会话，请重启 Argus。' : restoreHint}
                  </div>
                )}
                {(active || summarizing) && (
                  <ExecutionStrip
                    handoff={summarizing ? agentLabel : undefined}
                    start={session?.StartedAt}
                    steps={session?.Steps}
                    pending={pending}
                    jump={
                      inlineApproval
                        ? () => {
                            historySlice.latest()
                          }
                        : undefined
                    }
                  />
                )}
                {remind && !inlineApproval && (
                  <div className="focus-summary" role="status">
                    <span>
                      {waitingCount} 项等待 · {requests.length} 个决定
                    </span>
                    <button
                      onClick={() => {
                        save()
                        targetInbox('')
                        open('inbox')
                      }}
                    >
                      现在处理
                    </button>
                    <button onClick={() => hideNotice(signature)}>稍后再看</button>
                  </div>
                )}
                {pending && !inlineApproval && renderDecision(pending)}
                <QueueTray
                  key={key}
                  busy={busy || unconfirmed}
                  readOnly={!!session?.TaskID}
                  paused={session?.Paused}
                  items={queue.map((q) => ({
                    id: q.ID,
                    text: q.Text,
                    locked: q.State !== 'queued',
                    canGuide: canGuide && !q.References?.length,
                    details: [
                      ...(q.References ?? []).map(
                        (r) =>
                          ' · ' +
                          (r.Kind === 'mention' ? '@' : r.Kind === 'skill' ? '$' : '/') +
                          r.Name,
                      ),
                      ...(q.Files ?? []).map((file) => ' · ' + file.Name),
                    ].join(''),
                  }))}
                  resume={ready ? () => void submit('continue') : undefined}
                  promote={
                    active && !inlineApproval && features?.Steer && !queueOnly
                      ? (target) => void submit('promote', target)
                      : undefined
                  }
                  remove={(target) => void submit('remove', target)}
                  edit={async (target, text) => !!(await submit('editQueued', target, text))}
                  move={(target, to) => void submit('moveQueued', target, to)}
                />
                {id && badges[projectID]?.Notices?.[id] && (
                  <div className="ev-hint ev-warning">
                    <span>两段会话改到了同一处　{badges[projectID]?.Notices?.[id]}</span>
                    <button onClick={() => openHelper(projectID)}>查看重叠</button>
                  </div>
                )}
                {!id && !hasCommand && rev > 0 && (
                  <ReuseHint
                    key={linkScope}
                    id={projectID}
                    rev={rev}
                    scope={linkScope}
                    draft={draft}
                    links={currentLinks}
                    set={attachLinks}
                    recipient={agentLabel + ' · ' + model}
                    input={input}
                  />
                )}
                <section className="composer" {...attachments.events}>
                  {attachments.tray}
                  <ReferenceInput
                    key={JSON.stringify([key, agentId])}
                    scope={{ ProjectID: projectID, Session: id, Agent: agentId, Program: program }}
                    enabled={
                      !!project &&
                      !session?.InstallAdvice &&
                      !session?.TaskID &&
                      !session?.BatchID &&
                      !deleted &&
                      !session?.Archived
                    }
                    predictionTurn={session && !session.SummaryOnly ? session.PredictionTurn : null}
                    allowPrediction={
                      !!preferences.Prediction?.Enabled &&
                      !!preferences.Prediction.Route &&
                      !profile.Disconnected &&
                      ready &&
                      !!canSend &&
                      !pending &&
                      !session?.PendingNative &&
                      !session?.Paused &&
                      !queue.length &&
                      !attachments.files.length &&
                      !reviewReady &&
                      !dialog &&
                      !code &&
                      !reviewing
                    }
                    onSelection={() => refreshRefs((n) => n + 1)}
                    selected={refs}
                    draft={draft}
                    minimum={44}
                    aria-label={agentLabel + ' 消息'}
                    input={input}
                    readOnly={busy || deleted}
                    placeholder={
                      deleted
                        ? '仅可查看'
                        : offline && !restoreOnSend
                          ? '可先写草稿，恢复连接后发送'
                          : active
                            ? guideOnEnter
                              ? '补充要求，按 Enter 立即引导当前任务…'
                              : '输入后续任务，按 Enter 排队…'
                            : reviewReady
                              ? '请核对移交摘要，再发送下一步要求…'
                              : session?.BatchID || session?.InstallAdvice
                                ? '输入任务，按 Enter 发送，Shift + Enter 换行…'
                                : '输入消息，或使用  / 指令   $ 技能   @ 文件'
                    }
                    onKeyDown={(e) => enterToSend(e, send)}
                  />
                  <div>
                    {attachments.add}
                    <SessionAccessPicker
                      key={accessKey}
                      session={session}
                      supported={!!features?.SessionAccess}
                      agent={agentId}
                      agentLabel={agentLabel}
                      modes={installation?.AccessModes}
                      draftMode={draftMode}
                      savedDefault={draftAccess.savedValid ? profile.DefaultAccess : ''}
                      overridden={draftAccess.overridden}
                      busy={busy}
                      choose={changeAccess}
                      blocked={
                        session?.TaskID
                          ? '子任务沿用原生策略'
                          : !features?.SessionAccess
                            ? '由 Agent 管理权限'
                            : !session
                              ? ''
                              : offline
                                ? '恢复连接后核对权限'
                                : session.Archived || session.Detached
                                  ? '只读记录'
                                  : !ready ||
                                      queue.length ||
                                      session.ExecutionID ||
                                      pending ||
                                      unconfirmed ||
                                      session.PendingNative
                                    ? '请在会话空闲后切换权限'
                                    : ''
                      }
                    />
                    {!id && (
                      <IsolationChoice
                        checked={isolated}
                        disabled={busy}
                        change={isolate}
                        reason={isolationReason}
                      />
                    )}
                    {!id && !connected && (
                      <button className="link" onClick={settings}>
                        {agentHint}
                      </button>
                    )}
                    <ModelControl
                      agent={agentId}
                      agents={
                        id
                          ? undefined
                          : availableAgents.sort(
                              (a, b) =>
                                (preferredDraft.includes(a) ? preferredDraft.indexOf(a) : 99) -
                                (preferredDraft.includes(b) ? preferredDraft.indexOf(b) : 99),
                            )
                      }
                      chooseAgent={
                        id
                          ? undefined
                          : (v) => {
                              setAgent(v)
                              chooseModel('')
                            }
                      }
                      label="分配模型"
                      model={effortModel || '本机默认模型'}
                      models={[
                        ...(route.models.length ? [autoChoice()] : []),
                        ...choicesForProduct.map((value) => ({
                          value,
                          label: value,
                          content: (
                            <span title={value + ' · 占用 ' + (route.loads[value] || 0)}>
                              {value}
                            </span>
                          ),
                        })),
                      ]}
                      automatic={effortModel === 'auto'}
                      busy={busy}
                      locked={unavailableModel}
                      chooseModel={switchModel}
                      levels={offered}
                      native={
                        effortModel === effortCatalog?.DefaultModel
                          ? effortCatalog?.NativeEffort
                          : undefined
                      }
                      preference={profile.Efforts?.[effortModel || '']}
                      override={effort}
                      change={(v) => setLevels((old) => ({ ...old, [profileKey]: v }))}
                      reason={effortReason}
                      retry={
                        effortReason &&
                        !probe.loading &&
                        (!session || offline || agentId === 'codex')
                          ? () => void probe.scan(true)
                          : undefined
                      }
                    />
                    <DraftActions draft={draft}>
                      {(hasText) => {
                        const message = hasText || !!attachments.files.length || hasCommand
                        return (inlineApproval && !message) ||
                          (active && features?.Interrupt) ||
                          state === 'testing' ? null : (
                          <button
                            aria-label="发送"
                            className="send"
                            disabled={!canSend || !message}
                            onClick={send}
                          >
                            <ArrowUp size={18} />
                          </button>
                        )
                      }}
                    </DraftActions>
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
                {isolationBlocked && (
                  <p role="status" className="isolation-warning">
                    {isolationReason}请更换 Agent、项目或取消 worktree 后发送。
                  </p>
                )}
                <footer>
                  <FolderOpen size={14} />
                  <button
                    className="live-path"
                    title={session?.Workspace || directory}
                    onClick={manage}
                  >
                    {project?.Name || '本地环境'}
                  </button>
                  {activeBranch && (
                    <>
                      <em className="branch-slash">/</em>
                      <GitBranch size={14} />
                      <b className="branch-name" title={session?.Workspace || directory}>
                        {activeBranch}
                      </b>
                    </>
                  )}
                  <Usage
                    context={session?.Context}
                    empty={
                      agentId === 'agy'
                        ? '等待 Antigravity 上报用量。也可在原端通过 /usage 查看'
                        : '等待 ' + agentLabel + ' 上报上下文用量和容量'
                    }
                  />
                  {offline && canResume && (
                    <button
                      className="guide resume-session"
                      disabled={busy || failure}
                      onClick={() => submit('resume')}
                    >
                      <Plug size={14} />
                      {session?.NativeState === 'archived'
                        ? '重新核对'
                        : session?.NativeState === 'missing' ||
                            session?.NativeState === 'unavailable'
                          ? '重试恢复'
                          : '恢复连接'}
                    </button>
                  )}
                  {state === 'testing' ? (
                    <span>验证中</span>
                  ) : pending?.Kind === 'plan' ? (
                    <span>等待写入许可</span>
                  ) : null}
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
      {typeof dialog === 'object' && (
        <DetachDialog
          target={dialog.detach}
          close={back}
          detached={() => {
            pick(projectID)
            void sync.reload().catch(() => report('已解除关联，请刷新本地列表。'))
          }}
        />
      )}
      {dialog === 'missing' && session && (
        <Dialog title="确认原会话已删除" close={back} busy={busy}>
          <p>
            仅当你已在 Codex 删除「{session.Title}」时确认。Argus
            将停止尝试恢复此线程，保留本地记录和工作区。此操作不会删除任何文件。
          </p>
          <footer>
            <button onClick={back} disabled={busy}>
              取消
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                lock(true)
                try {
                  await host('ConfirmCodexDeletion', session.ID, session.Thread)
                } catch (e) {
                  report(String(e))
                } finally {
                  lock(false)
                  back()
                }
              }}
            >
              我已在 Codex 删除
            </button>
          </footer>
        </Dialog>
      )}
      {dialog === 'occupancy' && session && (
        <ModelUsage
          key={session.ID + session.Model}
          session={session}
          close={back}
          project={project?.Name || directory}
          branch={session.Workspace ? session.TaskBranch : project?.Branch}
          task={messages.find((m) => m.Role === 'user')?.Text || session.Title}
          agent={agentId}
          name={agentLabel}
        />
      )}
      {dialog === 'records' && session && (
        <ExecutionHistory session={session} close={() => open('')} />
      )}
      {(dialog === 'settings' || dialog === 'profile') && (
        <LiveSettings
          projects={projects.filter((p) => !p.Hidden)}
          initial={dialog === 'profile' ? '个人资料' : botServices?'工具与技能':undefined}
          preferences={preferences}
          save={(p) => {
            setPreferences(p)
            if (
              p.DefaultAgent &&
              p.DefaultAgent !== preferences.DefaultAgent &&
              !drafts.get(key) &&
              !attachments.files.length
            ) {
              setAgent(p.DefaultAgent)
              chooseModel('')
            }
          }}
          theme={theme}
          apply={setTheme}
          timing={timing}
          reminder={setTiming}
          close={() => {toServices(false);open('')}}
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
                pool={pool}
                sessions={sessions}
              />
            </>
          )}
        </LiveSettings>
      )}
      {removal && (
        <RemoveProjectDialog
          project={removal}
          sync={sync}
          busy={busy}
          close={() => removeProject(undefined)}
          removed={() => {
            if (projectID !== removal.ID) return
            if (bots || wb.page) selectThread('', '')
            else pick('')
          }}
        />
      )}
      {sync.picker && (
        <SyncPicker request={sync.picker} done={sync.complete} close={() => sync.edit(undefined)} />
      )}
      {(sync.message || sync.opening) && (
        <div role="status" className="sc-feedback">
          {sync.opening ? '正在读取原生会话…' : sync.message}
          {sync.message && <button onClick={() => sync.warn('')}>关闭</button>}
        </div>
      )}
      {dialog === 'search' && (
        <SearchCatalog
          overview={overview}
          sync={sync}
          projects={projects}
          sessions={sessions}
          pick={pick}
          close={() => open('')}
        />
      )}
      {dialog === 'create' && (
        <NewProject
          close={back}
          created={(pid, snap) => {
            update(snap)
            pick(pid)
          }}
        />
      )}
      {dialog === 'projects' && (
        <ManageProjects
          sync={sync}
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
