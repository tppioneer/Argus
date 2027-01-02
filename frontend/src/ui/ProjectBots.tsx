import { TaskDetail } from './TaskDetail.js'
import { BotModels, ExecutionSummary, BotRecipient, type ConfigSelection } from './BotModels.js'
import { ToolPicker, ToolHistory } from './BotTools.js'
import { Settings2, History, Database } from 'lucide-react'
import { agentNames } from '../client/extensions.js'
import { useBotReferences } from './BotReferences.js'
import { DraftActions, DraftInput, useComposerDraft } from './ComposerDraft.js'
import { CleanupProgress, RemoveBotDialog } from './BotCleanup.js'
import { useBotPort } from './BotPort.js'
import { encodeFiles, useAttachments } from './LiveAttachments.js'
import { Mascot, BotExamples } from './BotHome.js'

import { BotPlan, type PlanSelection } from './BotPlan.js'
import { enterToSend } from './enterToSend.js'
import type { Batch } from '../client/projectBots.js'
import { BotDrawer, BotTranscript } from './BotJournal.js'
import {
  LayoutDashboard,
  ArrowLeft,
  Bot,
  ChevronDown,
  Clock3,
  Layers,
  SquarePen,
  Square,
  Ellipsis,
  Monitor,
  ArchiveRestore,
} from 'lucide-react'
import type { Conversation } from '../client/projectBots.js'
import { useRef, useEffect, useLayoutEffect, useState } from 'react'
import { BotRoles } from './BotRoles.js'
import { ShieldCheck, Plus, ArrowUp, ArrowDown, FileText, ListChecks, Search } from 'lucide-react'
import type { LiveProject, LiveSession } from '../client/live.js'
import { newBot, emptyExample, type ProjectBot } from '../client/projectBots.js'
import {
  WorkForm,
  WorkCard,
  WorkPanel,
  ScopeCard,
  defaultWork,
  template,
  type Scope,
  type Work,
} from './BotWork.js'
import { Dialog } from './Controls.js'
import { useMenuPosition } from './useMenuPosition.js'
import { Dropdown } from './Dropdown.js'
import { BotTile, type Counts } from './BotTile.js'
import './project-bots.css'

type Props = {
  services?: () => void
  inServices?: boolean
  entry?: number
  target?: import('./BotBoard.js').BotNavigation
  board?: (bot: string, topic?: string) => Promise<void>
  sceneBot?: string
  displayName: string
  navigate: (info: { project?: string; name?: string }) => void
  space: () => void
  rules: import('../client/live.js').LiveDecision[]
  renderDecision: (
    d: import('../client/live.js').LiveDecision,
    later?: () => void,
  ) => React.ReactNode
  visible: boolean
  projects: LiveProject[]
  initial: string
  programs: string[]
  channels?: string[]
  sessions: LiveSession[]
  pick: (p: string, s: string) => void
  folder: () => void
}
const icons = { 任务: ListChecks, 分析: Search, 资料: FileText }
function ExecutionRecord({
  collapsed,
  children,
}: {
  collapsed: boolean
  children: React.ReactNode
}) {
  if (!collapsed) return <>{children}</>
  return (
    <details className="work-details">
      <summary>执行记录与任务操作</summary>
      {children}
    </details>
  )
}

export function ProjectBots(props: Props) {
  const host = useBotPort()
  const { visible, projects, initial, programs, folder } = props
  const messageInput = useRef<HTMLTextAreaElement>(null)
  const [cfg, configure] = useState(defaultWork)
  const [auto, activate] = useState(false)
  const [preview, review] = useState<Scope>()
  const [work, updateWork] = useState<Work>()
  const [managing, manage] = useState(false)
  const [editingWork, setEditingWork] = useState(false)
  const [modelEditor, setModelEditor] = useState<'new' | 'manage'>()
  const [picker, showTools] = useState<'' | 'create' | 'manage' | 'history'>('')
  const [hosts, setHosts] = useState<{ Agent: string; Path: string }[]>([])
  useEffect(() => {
    let live = true
    if (visible)
      host<{ Agent: string; Path: string }[]>('BotHosts')
        .then((rows) => {
          if (live) setHosts(rows ?? [])
        })
        .catch(() => {
          if (live) setHosts([])
        })
    return () => {
      live = false
    }
  }, [visible, host])
  const [simulated, second] = useState<string[]>([])
  useEffect(() => {
    if (props.visible && !props.channels)
      host<{ Agent: string }[]>('WorkerPrograms')
        .then((rows) => second([...new Set(rows.map((x) => x.Agent))]))
        .catch(() => second([]))
  }, [props.visible])
  const candidate = props.channels ?? simulated
  const [all, list] = useState<ProjectBot[]>([])
  const [id, choose] = useState(props.sceneBot ?? '')
  const [removing, remove] = useState<ProjectBot>()
  const anchor = useRef('')
  useLayoutEffect(() => {
    if (props.entry) {
      choose(props.target?.bot || '')
      switchTo(props.target?.topic || '')
      panel(props.target?.history ? '历史对话' : '')
      selectBatch(props.target?.batch || '')
      showTask(props.target?.task || '')
      edit(undefined)
      remove(undefined)
      report('')
    }
  }, [props.entry])
  const [form, edit] = useState<ProjectBot>()
  const [permissions, explain] = useState(false)

  const [role, tab] = useState<'Host' | 'Worker'>('Host')
  const [drafts] = useState(() => new Map<string, string>())
  const [confirmConfig, confirmChange] = useState<{
    scope?: Scope
    trust?: ProjectBot
    request: Record<string, unknown>
  }>()
  const [taskId, showTask] = useState('')
  const [feedback, setFeedback] = useState('')
  const [scope, show] = useState(false)
  const [busy, lock] = useState(false)
  const [error, report] = useState('')
  const bot = all.find((b) => b.ID === id)
  const project = projects.find((p) => p.ID === bot?.ProjectID)
  const { navigate } = props
  useLayoutEffect(() => {
    if (visible) navigate({ project: project?.Name, name: bot?.Name })
  }, [navigate, visible, project?.Name, bot?.Name])
  useEffect(() => {
    if (visible)
      host<ProjectBot[]>('ProjectBots')
        .then(list)
        .catch((e) => report(String(e)))
  }, [visible])
  const [counts, stats] = useState<Record<string, Counts>>({})
  useEffect(() => {
    if (!visible || bot || !all.length) return
    let timer = 0,
      disposed = false
    const refresh = async () => {
      try {
        const result = await host<Record<string, Counts>>('BotCounts')
        if (!disposed) stats(result)
      } catch (e) {
        if (!disposed) report(String(e))
      }
      if (!disposed) timer = window.setTimeout(refresh, document.hidden ? 10000 : 2000)
    }
    void refresh()
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [visible, bot, all])
  async function saveLimit(row: ProjectBot, value: number) {
    lock(true)
    report('')
    try {
      const updated = await host<ProjectBot>('BotLimit', row.ID, value)
      updated.BoardID = row.BoardID
      list((rows) => rows.map((b) => (b.ID === updated.ID ? updated : b)))
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  const [threads, read] = useState<Conversation[]>([])
  const [topic, switchTo] = useState('')
  const [deleting, confirmRemoval] = useState<Conversation>()
  const [drawer, panel] = useState('')
  const [more, expand] = useState(false)
  const moreButton = useRef<HTMLButtonElement>(null)
  const actions = useRef<HTMLDivElement>(null)
  const showActions = more && !!bot && visible
  useMenuPosition(showActions, moreButton, actions)
  useEffect(() => {
    if (!showActions) {
      expand(false)
      return
    }
    function outside(e: Event) {
      if (
        e.target instanceof Node &&
        !actions.current?.contains(e.target) &&
        !moreButton.current?.contains(e.target)
      )
        expand(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault()
        expand(false)
        moreButton.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      document.removeEventListener('keydown', escape)
    }
  }, [showActions])
  const [serial] = useState(() => ({ current: Promise.resolve() }))
  const revisions = useRef(new Map<string, number>())
  const scoped = threads.filter((c) => c.BotID === bot?.ID)
  const conversation = scoped.find((c) => c.ID === topic) ?? scoped[0]
  const reader = useRef<HTMLDivElement>(null)
  const offsets = useRef(new Map<string, number>())
  const [jump, seek] = useState<{ thread: string; batch: string }>()
  const openThread = (c: Conversation, b?: string) => {
    seek(b ? { thread: c.ID, batch: b } : undefined)
    switchTo(c.ID)
    selectBatch(b ?? c.Batches?.at(-1) ?? '')
    panel('')

    report('')
  }
  async function startThread() {
    if (!bot || busy) return
    lock(true)
    try {
      const c = await host<Conversation>('OpenBotConversation', bot.ID)
      read((rows) => [c, ...rows.filter((x) => x.ID !== c.ID)])
      openThread(c)
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  const [history, receive] = useState<Batch[]>([])
  const [current, selectBatch] = useState('')
  const active = history.filter((x) => x.BotID === bot?.ID)
  // Batch.Active is the shared pool occupancy, repeated on each batch.
  const running = new Set(
    active.flatMap((b) =>
      (b.Tasks || [])
        .filter(
          (t) => ['running', 'checking'].includes(t.State) && t.ExecutionID && !t.QueuePosition,
        )
        .map((t) => t.ExecutionID),
    ),
  ).size
  const batch = active.find((x) => x.ID === (current || conversation?.Batches?.at(-1)))
  const botID = bot?.ID
  const activeWork = work?.Scope?.Key && work.State !== 'revoked' ? work : undefined
  async function controlWork(action: string) {
    if (!bot || !work) return
    try {
      await host('ControlBotWork', bot.ID, work.Revision, action)
      if (action === 'revoke') manage(false)
      updateWork(await host<Work>('BotWork', bot.ID))
      if (action === 'revoke') manage(false)
    } catch (e) {
      report(String(e))
    }
  }
  useEffect(() => {
    updateWork(undefined)
    manage(false)
    if (!botID || !visible) return
    let stale = false,
      timer = 0
    async function check() {
      try {
        const v = await host<Work>('BotWork', botID)
        if (!stale) updateWork(v)
      } catch (e) {
        if (!stale) report(String(e))
      }
      if (!stale) timer = window.setTimeout(check, 4000)
    }
    void check()
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [botID, visible])
  const selection = useRef<PlanSelection | null>(null)
  const turn = conversation?.Messages?.find((m) => m.Kind === 'stream')
  const streaming = !!conversation?.Messages?.some((m) => m.Kind === 'stream')
  const fast = streaming || batch?.State === 'planning'
  const latest = conversation?.Messages?.at(-1)
  useEffect(() => {
    if (!visible || !botID || busy) return
    let closed = false,
      timer = 0
    const load = async () => {
      try {
        const items = await host<Batch[]>('BotBatches', botID)
        let conversations = await host<Conversation[]>('BotConversations', botID)
        if (!closed && !conversations.length) {
          const initial = await host<Conversation>('InitialBotConversation', botID)
          if (initial.ID) conversations = [initial]
        }
        if (!closed) read(conversations)
        if (!closed) receive(items)
      } catch (e) {
        if (!closed) report(String(e))
      }
      if (!closed) timer = window.setTimeout(load, fast ? 100 : 750)
    }
    void load()
    return () => {
      closed = true
      clearTimeout(timer)
    }
  }, [visible, botID, current, busy, fast])
  const key = [bot?.ProjectID, botID, conversation?.ID].join('/')
  const draft = useComposerDraft(drafts, key, conversation?.Draft)
  const [fileDrafts] = useState(() => new Map<string, File[]>())
  const attachments = useAttachments(fileDrafts, key, busy, report)
  const hasFiles = attachments.files.length > 0
  const [postponed, later] = useState<string[]>([])
  const defer = (id: string) =>
    later((prev) => (id ? [...prev, id] : prev.filter((x) => x !== request?.ID)))
  const query = conversation?.Messages?.some((m) => m.Kind === 'query')
  const rule =
    props.rules.find((r) => r.SessionID === batch?.ID) ??
    (query ? props.rules.find((r) => active.some((b) => b.ID === r.SessionID)) : undefined)
  const pendingAction = props.sessions
    .flatMap((s) => s.Decisions ?? [])
    .find(
      (d) =>
        d.State === 'pending' &&
        (query ? active : batch ? [batch] : []).some((b) =>
          b.Tasks?.some((t) => t.SessionID === d.SessionID),
        ),
    )
  const request = rule ?? pendingAction

  const thread = conversation?.ID ?? ''
  const messageCount = conversation?.Messages?.length
  function rememberPosition(el: HTMLDivElement) {
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 36) offsets.current.delete(thread)
    else offsets.current.set(thread, el.scrollTop)
  }
  useLayoutEffect(() => {
    const el = reader.current
    if (!visible || !el || !thread) return
    if (jump?.thread === thread && jump.batch === batch?.ID) {
      el.querySelector('.bot-plan')?.scrollIntoView({ block: 'nearest' })
      rememberPosition(el)
      seek(undefined)
    } else {
      el.scrollTop = offsets.current.get(thread) ?? el.scrollHeight
    }
  }, [
    visible,
    thread,
    messageCount,
    latest?.Body,
    latest?.ReportState,
    batch?.Preview?.length,
    batch?.ID,
    batch?.Version,
    batch?.State,
    jump,
  ])
  const references = useBotReferences(
    visible && bot ? bot.ID : '',
    thread,
    drawer,
    () => panel(''),
    report,
  )
  if (!visible) return null
  const options = programs.map((value, i) => ({
    value,
    label: 'Codex' + (programs.length > 1 ? ' ' + (i + 1) : ''),
    description: value,
  }))
  const hostChoices = [
    ...options.map((o) => ({ ...o, agent: 'codex' })),
    ...hosts.map((x) => ({
      value: x.Path,
      label: agentNames[x.Agent] || x.Agent,
      description: x.Path,
      agent: x.Agent,
    })),
  ]
  async function deleteBot(b: ProjectBot, token?: string) {
    if (busy) return
    lock(true)
    report('')
    try {
      await serial.current
      if (token) await host('DeleteBotAndArchive', b.ProjectID, b.ID, b.Revision, token)
      else await host('DeleteBot', b.ProjectID, b.ID, b.Revision)
      for (const map of [drafts, fileDrafts]) {
        for (const k of map.keys()) if (k.startsWith(b.ProjectID + '/' + b.ID + '/')) map.delete(k)
      }
      list((rows) => rows.filter((x) => x.ID !== b.ID))
      read((rows) => rows.filter((x) => x.BotID !== b.ID))
      receive((rows) => rows.filter((x) => x.BotID !== b.ID))
      choose('')
      panel('')
      remove(undefined)
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  const create = () => {
    report('')
    tab('Host')
    setEditingWork(false)
    review(undefined)
    activate(false)
    configure({ ...defaultWork, Instruction: '按问题拆分任务，委派子 Agent 并汇总结果。' })
    edit({
      ...newBot(
        initial || projects.find((p) => p.Available)?.ID || '',
        hostChoices[0]?.value ?? '',
      ),
      HostAgent: hostChoices[0]?.agent ?? 'codex',
    })
  }
  async function viewBoard(row: ProjectBot, thread?: string) {
    if (!props.board || busy) return
    lock(true)
    try {
      await props.board(row.ID, thread)
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  async function save() {
    if (!form || busy) return
    lock(true)
    report('')
    try {
      let b: ProjectBot
      if (auto && (!form.ID || editingWork)) {
        if (!preview) {
          review(await host<Scope>('PreviewBotWork', form, cfg))
          return
        }
        const req = {
          Bot: form,
          Config: cfg,
          Key: preview.Key,
          Revision: editingWork ? work?.Revision : 0,
        }
        if (editingWork) {
          await host('UpdateBotWork', req)
          updateWork(await host<Work>('BotWork', form.ID))
          b = form
        } else b = await host<ProjectBot>('CreateWorkingBot', req)
        review(undefined)
        setEditingWork(false)
        manage(false)
      } else {
        const next = { ...form }
        if (!form.ID) {
          next.Host = { ...form.Host, Prompt: cfg.Instruction }
          if (cfg.Source) {
            const scope = await host<Scope>('PreviewBotWork', form, { ...cfg, Level: 'read' })
            next.Tools = scope.Readers.map((Name) => ({
              Server: scope.Server,
              Source: scope.Source,
              Name,
            }))
          }
        }
        b = await host<ProjectBot>('SaveBot', next)
      }
      list([b, ...all.filter((x) => x.ID !== b.ID)])
      choose(b.ID)
      if (!form.ID) selectBatch('')
      edit(undefined)
    } catch (e) {
      report(String(e))
    } finally {
      lock(false)
    }
  }
  function example(i: number, delta: number) {
    if (!form) return
    const rows = [...form.Examples]
    const [item] = rows.splice(i, 1)
    if (item && delta) rows.splice(i + delta, 0, item)
    edit({ ...form, Examples: rows })
  }
  const put = (value: string, persist = true) => {
    draft.set(value)
    if (conversation && persist) {
      const { ID, BotID, Revision } = conversation
      serial.current = serial.current
        .then(async () => {
          // A newer edit in this same thread already queued its own save.
          if (draft.read() !== value) return
          const rev = await host<number>(
            'SaveBotDraft',
            BotID,
            ID,
            value,
            Math.max(revisions.current.get(ID) ?? 0, Revision),
          )
          revisions.current.set(ID, rev)
        })
        .catch((e) => report(String(e)))
    }
  }
  async function action(method: string, value: Record<string, unknown>) {
    if (busy || !bot) return false
    report('')
    lock(true)
    try {
      await serial.current
      const payload =
        method === 'PostBotMessage' && hasFiles
          ? { ...value, Files: await encodeFiles(attachments.files) }
          : value
      const result = await host<string | Batch>(method, payload)
      if (method === 'PostBotMessage') attachments.clear()
      if (method === 'PostBotMessage' || value.Action === 'append') {
        const [, foreign] = splitDraft(draft.read())
        put(foreign.join('\n'), method !== 'PostBotMessage' || !!foreign.length)
        if (foreign.length) report('其他项目的原文已留在草稿中，请切换 Bot。')
      }
      const items = await host<Batch[]>('BotBatches', bot.ID)
      receive(items)
      read(await host<Conversation[]>('BotConversations', bot.ID))
      selectBatch(
        typeof result === 'string'
          ? result === conversation?.Batches?.at(-1)
            ? ''
            : result
          : result.ID,
      )
      return true
    } catch (e) {
      report(String(e))
      return false
    } finally {
      lock(false)
    }
  }
  const control = (Action: string, Text = '', TaskID = '') =>
    action('ControlBatch', { Action, Text, TaskID, BatchID: batch?.ID, Revision: batch?.Revision })
  const splitDraft = (text: string) =>
    text.split('\n').reduce<[string[], string[]]>(
      (out, line) => {
        out[
          projects.some(
            (p) => p.Name !== project?.Name && line.toLowerCase().includes(p.Name.toLowerCase()),
          )
            ? 1
            : 0
        ].push(line)
        return out
      },
      [[], []],
    )

  async function removeTopic(c: Conversation) {
    if (!bot || c.BotID !== bot.ID || busy) return
    lock(true)
    try {
      await serial.current
      await host(
        'DeleteBotConversation',
        bot.ProjectID,
        bot.ID,
        c.ID,
        Math.max(c.Revision, revisions.current.get(c.ID) || 0),
        c.Batches?.length || 0,
      )
      const remaining = scoped.filter((x) => x.ID !== c.ID)
      const removedKey = [bot.ProjectID, bot.ID, c.ID].join('/')
      fileDrafts.delete(removedKey)
      offsets.current.delete(c.ID)
      revisions.current.delete(c.ID)
      drafts.delete(removedKey)
      if (!remaining.length) {
        remaining.push(await host<Conversation>('OpenBotConversation', bot.ID))
        panel('')
      }
      read(remaining)
      if (conversation?.ID === c.ID) {
        seek(undefined)
        switchTo(remaining[0]?.ID || '')
        selectBatch(remaining[0]?.Batches?.at(-1) || '')
      }
      report('')
    } catch (e) {
      report(String(e))
    } finally {
      confirmRemoval(undefined)
      lock(false)
    }
  }
  const controllerReady =
    !!bot &&
    hostChoices.some((o) => o.value === bot.Program && o.agent === (bot.HostAgent || 'codex'))
  const assignmentHint = !controllerReady
    ? '请前往设置 → Agent 与模型接入原主控 ' + (agentNames[bot?.HostAgent || 'codex'] || '')
    : ''
  async function saveExecution(
    next: Partial<ConfigSelection>,
    confirmed?: Record<string, unknown>,
  ) {
    if (!bot || busy) return
    report('')
    lock(true)
    try {
      let request: Record<string, unknown> = confirmed ?? {
        RequestID: crypto.randomUUID(),
        BotID: bot.ID,
        Revision: bot.Revision,
        PolicyRevision: work?.Revision ?? 0,
        HostModel: next.HostModel ?? '',
        Binding: next.Binding,
        Pools: next.WorkerPools,
        Limit: next.Limit,
        Execution: next.Execution,
      }
      if (!confirmed && (activeWork || next.Execution || bot.Execution?.Autonomous)) {
        const { Scope, TrustKey, Bot } = await host<{
          Scope?: Scope
          TrustKey?: string
          Bot: ProjectBot
        }>('PreviewBotExecution', request)
        if (Scope || TrustKey) {
          confirmChange({
            scope: Scope,
            trust: TrustKey ? Bot : undefined,
            request: { ...request, TrustKey, PreviewKey: Scope?.Key },
          })
          return
        }
      }
      const updated = await host<ProjectBot>('ApplyBotExecution', request)
      list((rows) => rows.map((b) => (b.ID === updated.ID ? updated : b)))
      confirmChange(undefined)
      setModelEditor(undefined)
      setFeedback(
        updated.HostModel !== bot.HostModel
          ? '主控模型已更新，本 Bot 下次调用生效。'
          : '已保存执行配置，权限变更时请核对在途任务。',
      )
      window.setTimeout(() => setFeedback(''), 3800)
      if (activeWork) updateWork(await host<Work>('BotWork', updated.ID))
    } catch (e) {
      report(String(e))
      if (!confirmed && next.Binding) throw e
    } finally {
      lock(false)
    }
  }
  const activity = activeWork && activeWork.Topic === thread ? activeWork : undefined
  const detailsOnly =
    (batch?.State === 'done' && batch.Tasks?.some((t) => !!t.Handoff)) ||
    (batch?.State === 'running' &&
      batch.Tasks?.every(
        (t) => !t.Rule && ['ready', 'running', 'analyzed', 'verified'].includes(t.State),
      )) ||
    (!!batch?.Claim &&
      ['running', 'done'].includes(batch.State) &&
      batch.Tasks?.length === 1 &&
      ['ready', 'running', 'verified', 'analyzed'].includes(batch.Tasks[0]!.State))
  const chatting = !!batch || !!conversation?.Messages?.length
  const send = () => {
    const text = draft.read()
    const message = text.trim() ? text : hasFiles ? '请查看所附文件。' : ''
    const [local] = splitDraft(text)
    if (!conversation || !bot || !message || busy || assignmentHint) return
    if (text.trim() && !local.join('').trim()) {
      report('请切换到标题所属项目。')
      return
    }
    offsets.current.delete(thread)
    void action('PostBotMessage', {
      ID: crypto.randomUUID(),
      BotID: bot.ID,
      ConversationID: conversation?.ID,
      BatchID: batch?.ID ?? '',
      Revision: batch?.Revision ?? 0,
      ...(batch &&
      selection.current?.batch === batch.ID &&
      selection.current.version === batch.Version
        ? { Workers: selection.current.workers, Deferred: selection.current.deferred }
        : {}),

      Text: !text.trim() ? message : local.join('\n'),
    })
  }
  return (
    <main
      data-panel={drawer === '项目任务' || references.reading || (managing && !drawer)}
      data-reading={references.reading}
      className={bot ? 'project-bots ' + (!chatting ? 'bot-home' : '') : 'wb-gallery bot-gallery'}
    >
      {!bot && (
        <>
          <header>
            <h1>我的 Bot</h1>
            <span>{all.length}</span>
            <button className="wb-btn blue" disabled={busy} onClick={create}>
              <Plus size={17} />
              新建 Bot
            </button>
          </header>
          {props.board && <CleanupProgress generation={all.length} />}
          {!all.length ? (
            <div className="wb-empty">
              <i>
                <Bot size={34} />
              </i>
              <h2>创建第一个 Bot</h2>
              <p>绑定项目，由主控拆分任务、跟进进度并收集结果。</p>
              <button onClick={folder}>打开本地项目</button>
            </div>
          ) : (
            <div className="wb-tiles">
              {all.map((b) => (
                <BotTile
                  key={b.ID}
                  bot={b}
                  board={props.board ? () => void viewBoard(b) : undefined}
                  project={projects.find((p) => p.ID === b.ProjectID)?.Name || b.ProjectID}
                  busy={busy}
                  stats={counts[b.ID]}
                  restore={(node) => {
                    if (node && b.ID === anchor.current) {
                      node.focus()
                      anchor.current = ''
                    }
                  }}
                  enter={() => {
                    report('')
                    choose(b.ID)
                    selectBatch('')
                  }}
                  change={(value) => void saveLimit(b, value)}
                  remove={() => {
                    report('')
                    remove(b)
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}
      {bot && (
        <div className="review-bar">
          <button
            disabled={busy}
            aria-label="返回全部 Bot"
            title="返回全部 Bot"
            onClick={() => {
              anchor.current = bot.ID
              panel('')
              choose('')
              selectBatch('')
              report('')
            }}
          >
            <ArrowLeft size={17} />
          </button>
          <Mascot />
          {bot ? (
            <Dropdown
              label="切换 Bot"
              heading="我的 Bot"
              value={bot.ID}
              options={all.map((b) => ({
                value: b.ID,
                label: b.Name,
                description: projects.find((p) => p.ID === b.ProjectID)?.Name,
              }))}
              busy={busy}
              select={(v) => {
                choose(v)
                selectBatch('')
              }}
            />
          ) : (
            <b>我的 Bot</b>
          )}
          {bot && (
            <>
              <span className="bot-topic">{conversation?.Title || '新对话'}</span>
              {activeWork && (
                <button
                  className="work-status"
                  onClick={() => {
                    panel('')
                    manage(!managing)
                  }}
                >
                  <i />
                  {activeWork.Checking
                    ? '检查中'
                    : activeWork.State === 'active'
                      ? '主动工作中'
                      : activeWork.State === 'paused'
                        ? '已暂停'
                        : '待核对'}
                  <ChevronDown size={13} />
                </button>
              )}
              {props.board && (
                <button
                  className="bot-project bb-jump"
                  disabled={busy}
                  onClick={() => void viewBoard(bot, conversation?.ID)}
                >
                  <LayoutDashboard size={15} />
                  {!bot.BoardID
                    ? '创建台面'
                    : props.target?.topic === conversation?.ID && props.target?.bot === bot.ID
                      ? '返回台面'
                      : '查看台面'}
                </button>
              )}
              <button
                className="bot-project"
                onClick={() => panel(drawer === '项目任务' ? '' : '项目任务')}
              >
                <Layers size={15} />
                {running > 0 ? (
                  <span className="bot-count" title="当前 Bot · 全部对话">
                    {running} 项执行中
                  </span>
                ) : null}
                项目任务
              </button>
              <button disabled={busy} onClick={startThread}>
                <SquarePen size={15} />
                开始新对话
              </button>
              <button
                ref={moreButton}
                aria-expanded={showActions}
                aria-label="更多操作"
                onClick={() => expand(!more)}
              >
                <Ellipsis size={17} />
              </button>
            </>
          )}
          {showActions && (
            <div
              ref={actions}
              popover={bot ? 'manual' : undefined}
              className={bot ? 'bot-options' : 'review-row'}
            >
              {bot && (
                <>
                  <button
                    onClick={() => {
                      expand(false)
                      manage(false)
                      panel('历史对话')
                    }}
                  >
                    <Clock3 size={16} />
                    <span>历史对话</span>
                  </button>
                  <button
                    onClick={() => {
                      expand(false)
                      setModelEditor('manage')
                    }}
                  >
                    <Layers size={16} />
                    <span>执行配置</span>
                  </button>
                  <button
                    onClick={() => {
                      expand(false)
                      showTools('manage')
                    }}
                  >
                    <Settings2 size={16} />
                    <span>主控 MCP 工具 · {bot.Tools?.length ?? 0} 项</span>
                  </button>
                  <button
                    onClick={() => {
                      expand(false)
                      showTools('history')
                    }}
                  >
                    <History size={16} />
                    <span>工具调用记录</span>
                  </button>
                </>
              )}
              {active.length > 0 && (
                <button
                  onClick={() => {
                    expand(false)
                    props.space()
                  }}
                >
                  <ArchiveRestore size={16} />
                  <span>回收空间</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {removing && (
        <RemoveBotDialog
          key={removing.ID}
          bot={removing}
          project={projects.find((p) => p.ID === removing.ProjectID)?.Name || removing.ProjectID}
          busy={busy}
          error={error}
          close={() => {
            remove(undefined)
            report('')
          }}
          confirm={(token) => void deleteBot(removing, token)}
          visit={() => {
            choose(removing.ID)
            remove(undefined)
            report('')
            panel('项目任务')
          }}
        />
      )}
      {activeWork && bot && managing && !drawer && (
        <WorkPanel
          work={activeWork}
          close={() => manage(false)}
          action={(a) => void controlWork(a)}
          edit={() => {
            setEditingWork(true)
            const { Server, Source, Level, Minutes, Branch, Instruction } = activeWork.Scope
            configure({ Server, Source, Level, Minutes, Branch, Instruction })
            activate(true)
            review(undefined)
            edit(bot)
          }}
        />
      )}
      {bot && references.content}
      {bot && drawer && (
        <BotDrawer
          mode={drawer}
          close={() => panel('')}
          threads={scoped}
          rows={active}
          name={project?.Name + ' · ' + bot.Name}
          select={openThread}
          remove={confirmRemoval}
          visit={(sid) => props.pick(bot.ProjectID, sid)}
        />
      )}
      {deleting && (
        <Dialog title="删除对话" close={() => confirmRemoval(undefined)} busy={busy}>
          <section className="topic-confirm">
            <strong>{deleting.Title}</strong>
            <small>
              {deleting.Batches?.length || 0} 批 · 对话 ID {deleting.ID}
            </small>
            <p>
              从历史中移除这段对话并清空草稿，无法在界面恢复。保留项目任务、执行回执和子会话。此操作不会擦除本机审计记录。
            </p>
            <footer>
              <button disabled={busy} onClick={() => confirmRemoval(undefined)}>
                取消
              </button>
              <button
                className="primary"
                disabled={busy}
                onClick={() => void removeTopic(deleting)}
              >
                确认删除
              </button>
            </footer>
          </section>
        </Dialog>
      )}
      {!removing && !form && error && <p role="alert">{error}</p>}
      {bot && (
        <>
          {chatting ? (
            <div
              className="bot-scroll"
              ref={reader}
              key={thread}
              onScroll={(e) => rememberPosition(e.currentTarget)}
            >
              <BotTranscript
                link={references.visit}
                visit={(sid) => props.pick(bot.ProjectID, sid)}
                name={bot.Name}
                messages={conversation?.Messages}
                batches={active}
                open={(id) => {
                  const origin = scoped.find((x) => x.Batches?.includes(id))
                  if (origin) openThread(origin, id)
                }}
                propose={(value) => put(draft.read() ? draft.read() + '\n' + value : value)}
                follow={(b, t, text) => {
                  if (!conversation || busy) return
                  lock(true)
                  host<string>('FollowBotTask', {
                    ID: crypto.randomUUID(),
                    BatchID: b.ID,
                    Revision: b.Revision,
                    TaskID: t.ID,
                    ConversationID: conversation.ID,
                    ExecutionID: t.ExecutionID,
                    SessionID: t.SessionID,
                    Text: text,
                  })
                    .then(() => panel('项目任务'))
                    .catch((e) => report(String(e)))
                    .finally(() => lock(false))
                }}
                batchID={batch?.ID}
              >
                {activity && !batch && (
                  <section className="work-card">
                    <header>
                      <Clock3 size={18} />
                      <div>
                        <strong>
                          {activity.Scope.Server} · {activity.Scope.Branch}
                        </strong>
                        <small>{activity.History?.[0]?.Detail || '正在核对当前指派'}</small>
                      </div>
                    </header>
                    <footer>
                      {activity.State === 'active'
                        ? '每 ' + activity.Scope.Minutes + ' 分钟检查一次'
                        : activity.State === 'paused'
                          ? '已暂停新检查'
                          : '待核对'}
                      <button onClick={() => manage(true)}>查看记录 ›</button>
                    </footer>
                  </section>
                )}
                {batch && (
                  <div className="bot-bubble">
                    <strong>
                      <Mascot />
                      {bot.Name}
                    </strong>
                    {batch.Tasks?.length &&
                    (batch.Claim ||
                      ['running', 'paused', 'done'].includes(batch.State) ||
                      batch.Tasks.some((t) => t.Ticket?.Goal === 'merge')) ? (
                      <WorkCard
                        detail={showTask}
                        batch={batch}
                        project={project?.Name || ''}
                        limit={bot.Limit || 3}
                        open={() => panel('项目任务')}
                      />
                    ) : null}
                    {taskId && batch.Tasks?.some((t) => t.ID === taskId) && (
                      <TaskDetail
                        key={taskId}
                        batch={batch}
                        task={batch.Tasks.find((t) => t.ID === taskId)!}
                        change={showTask}
                        root={project?.Directory || ''}
                        channels={[...(programs.length ? ['codex'] : []), ...candidate]}
                      />
                    )}
                    <ExecutionRecord key={batch.ID} collapsed={!!detailsOnly}>
                      <BotPlan
                        selection={selection}
                        hasSummary={
                          !!conversation?.Messages?.some(
                            (m) => m.Kind === 'summary' && m.Ref === batch.ID,
                          )
                        }
                        sessions={props.sessions}
                        control={control}
                        visit={(sid) => props.pick(batch.ProjectID, sid)}
                        key={batch.ID + batch.Version}
                        batch={batch}
                        root={project?.Directory ?? ''}
                        busy={busy}
                        candidates={programs.length ? ['codex', ...candidate] : candidate}
                        approve={(
                          Mode,
                          Target,
                          Scope,
                          Workers,
                          Deferred,
                          Start,
                          SyncTarget,
                          BranchPattern,
                        ) =>
                          action('ApprovePlan', {
                            SyncTarget,
                            BranchPattern,
                            BatchID: batch.ID,
                            Revision: batch.Revision,
                            Mode,
                            Target,
                            Scope,
                            Workers,
                            Deferred,
                            Start,
                          })
                        }
                      />
                    </ExecutionRecord>
                  </div>
                )}
              </BotTranscript>
            </div>
          ) : (
            <div className="work-blank">
              <div className="relay-welcome">
                <Mascot />
                <h1>今天想一起处理什么？</h1>
                <p>
                  {activeWork
                    ? '可以继续安排任务。新对话不会改变主动工作范围。'
                    : '发给我一组问题单，或描述一个任务。我来拆分、分派并汇总结果。'}
                </p>
              </div>
              {!chatting && conversation && (
                <BotExamples
                  edit={() => {
                    setEditingWork(false)
                    review(undefined)
                    edit(bot)
                  }}
                  examples={bot.Examples.filter((x) => !x.Hidden).map((x) => ({
                    title: x.Title,
                    text: x.Text,
                    Icon: icons[x.Icon as keyof typeof icons] ?? ListChecks,
                    click: () => {
                      messageInput.current?.focus()
                      const text = draft.read()
                      put(text + (text && !text.endsWith('\n') ? '\n' : '') + x.Text)
                    },
                  }))}
                />
              )}
            </div>
          )}
          {request && (
            <div className="bot-question">
              <strong>需要你决定</strong>
              {rule && rule.SessionID !== batch?.ID && (
                <button
                  className="guide"
                  onClick={() => {
                    const c = scoped.find((x) => x.Batches?.includes(rule.SessionID))
                    if (c) openThread(c, rule.SessionID)
                  }}
                >
                  回到原对话
                </button>
              )}
              {!postponed.includes(request.ID) ? (
                <>
                  {props.renderDecision(
                    request,
                    request.Permission ? undefined : () => defer(request.ID),
                  )}
                  {pendingAction === request && (
                    <button onClick={() => props.pick(bot.ProjectID, request.SessionID)}>
                      回到来源会话
                    </button>
                  )}
                </>
              ) : (
                <button onClick={() => defer('')}>继续处理决定</button>
              )}
            </div>
          )}
          <div className="review-input bot-input relay-box" {...attachments.events}>
            {attachments.tray}
            {batch?.State === 'review' && (
              <button className="guide" onClick={() => seek({ thread, batch: batch.ID })}>
                查看当前分工
              </button>
            )}
            <DraftInput
              draft={draft}
              change={put}
              disabled={busy || !conversation}
              aria-label="任务目标"
              placeholder={'给' + bot.Name + '发消息…'}
              onKeyDown={(e) => enterToSend(e, send)}
              input={messageInput}
              minimum={44}
              rows={2}
            />
            {assignmentHint && <small role="status">{assignmentHint}</small>}
            <div className="review-row">
              {attachments.add}
              <button
                className="work-access"
                onClick={() => {
                  if (activeWork) {
                    panel('')
                    manage(true)
                  } else show(true)
                }}
              >
                <ShieldCheck size={15} />
                {activeWork ? '工作范围' : '按任务授权'}
                <ChevronDown size={12} />
              </button>
              <BotRecipient
                key={bot.ID}
                bot={bot}
                busy={busy}
                select={(HostModel) => {
                  if (HostModel !== (bot.HostModel || '')) void saveExecution({ HostModel })
                }}
              />
              <DraftActions draft={draft}>
                {(hasText) =>
                  turn && conversation?.Turn && !hasText && !hasFiles ? (
                    <button
                      className="primary"
                      aria-label="停止主控回复"
                      title="仅停止本次主控回复"
                      onClick={() =>
                        void host(
                          'StopBotTurn',
                          bot.ID,
                          conversation.ID,
                          turn.ID,
                          conversation.Turn,
                        ).catch((e) => report(String(e)))
                      }
                    >
                      <Square size={13} fill="currentColor" />
                    </button>
                  ) : (
                    <button
                      className="primary"
                      aria-label="发送消息"
                      title="发送消息"
                      disabled={
                        busy || (!hasText && !hasFiles) || !conversation || !!assignmentHint
                      }
                      onClick={send}
                    >
                      <ArrowUp size={18} />
                    </button>
                  )
                }
              </DraftActions>
            </div>
          </div>
          <div className="bot-meta">
            <Monitor size={14} />
            本地环境　｜　{project?.Name}
            <span>Enter 发送　 Shift + Enter 换行</span>
          </div>
        </>
      )}
      {scope && (
        <Dialog title="按任务授权" close={() => show(false)}>
          <p>{project?.Directory}</p>主控只查询、委派与汇总。子 Agent
          按每次任务确认的范围执行，新增任务不继承之前的交付权限。
        </Dialog>
      )}
      {form && !props.inServices && (
        <Dialog
          title={
            preview
              ? '确认主动工作范围'
              : editingWork
                ? '编辑主动工作'
                : form.ID
                  ? '编辑示例'
                  : '新建 Bot'
          }
          close={() => {
            edit(undefined)
            setEditingWork(false)
            review(undefined)
          }}
          busy={busy}
        >
          <div className="bot-form bot-editor">
            {preview ? (
              <ScopeCard
                scope={preview}
                project={projects.find((p) => p.ID === form.ProjectID)?.Name || form.ProjectID}
              />
            ) : form.ID && !editingWork ? (
              <>
                {form.Examples.map((x, i) => {
                  const set = (patch: Partial<typeof x>) =>
                    edit({
                      ...form,
                      Examples: form.Examples.map((y, j) => (i === j ? { ...y, ...patch } : y)),
                    })
                  return (
                    <section key={i}>
                      <div className="review-row">
                        <Dropdown
                          label="示例图标"
                          heading="图标"
                          busy={false}
                          value={x.Icon}
                          options={Object.entries(icons).map(([value, Icon]) => ({
                            value,
                            label: value,
                            icon: <Icon size={15} />,
                          }))}
                          select={(Icon) => set({ Icon })}
                        />
                        <input
                          aria-label="示例标题"
                          value={x.Title}
                          onChange={(e) => set({ Title: e.target.value })}
                        />
                        <button aria-label="上移" disabled={!i} onClick={() => example(i, -1)}>
                          <ArrowUp size={16} />
                        </button>
                        <button
                          aria-label="下移"
                          disabled={i === form.Examples.length - 1}
                          onClick={() => example(i, 1)}
                        >
                          <ArrowDown size={16} />
                        </button>
                        <button onClick={() => set({ Hidden: !x.Hidden })}>
                          {x.Hidden ? '显示' : '隐藏'}
                        </button>
                        <button onClick={() => example(i, 0)}>删除</button>
                      </div>
                      <textarea
                        aria-label="示例内容"
                        value={x.Text}
                        onChange={(e) => set({ Text: e.target.value })}
                      />
                    </section>
                  )
                })}
                <button
                  onClick={() => edit({ ...form, Examples: [...form.Examples, emptyExample()] })}
                >
                  添加示例
                </button>
              </>
            ) : (
              <>
                {!editingWork && (
                  <>
                    <div className="work-name">
                      <Mascot />
                      <input
                        placeholder="Bot 名称"
                        aria-label="Bot 名称"
                        value={form.Name}
                        onChange={(e) => edit({ ...form, Name: e.target.value })}
                      />
                    </div>
                  </>
                )}
                <WorkForm
                  execution={
                    !editingWork && (
                      <ExecutionSummary bot={form} open={() => setModelEditor('new')} />
                    )
                  }
                  project={
                    editingWork ? undefined : (
                      <Dropdown
                        label="绑定项目"
                        heading="已打开项目"
                        value={form.ProjectID}
                        options={projects
                          .filter((p) => p.Available)
                          .map((p) => ({ value: p.ID, label: p.Name, description: p.Directory }))}
                        busy={busy}
                        select={(ProjectID) => {
                          configure({ ...cfg, Source: '', Server: '' })
                          edit({ ...form, ProjectID, Tools: [] })
                        }}
                      />
                    )
                  }
                  form={form}
                  value={cfg}
                  set={configure}
                  auto={auto}
                  busy={busy}
                  services={props.services}
                  manage={editingWork}
                  toggle={(v) => {
                    activate(v)
                    configure({
                      ...cfg,
                      Instruction:
                        v && cfg.Instruction === '按问题拆分任务，委派子 Agent 并汇总结果。'
                          ? template
                          : !v && cfg.Instruction === template
                            ? '按问题拆分任务，委派子 Agent 并汇总结果。'
                            : cfg.Instruction,
                    })
                  }}
                />
                <details>
                  <summary>高级选项</summary>
                  {auto && (
                    <div className="review-row">
                      最高执行范围
                      <Dropdown
                        label="执行范围"
                        heading="仅限制授权上限"
                        value={cfg.Level}
                        busy={busy}
                        options={[
                          { value: 'read', label: '仅分析' },
                          { value: 'verify', label: '本地修复与验证' },
                          { value: 'mr', label: '提交 MR 并跟进' },
                        ]}
                        select={(Level) => configure({ ...cfg, Level })}
                      />
                    </div>
                  )}
                  {!editingWork && (
                    <>
                      <div className="role-policy">
                        <ShieldCheck size={18} />
                        <div>
                          <button onClick={() => explain(true)}>固定规则 ›</button>
                          <strong>主控与子 Agent 分工</strong>
                          <p>主控查询与汇总。工程执行和业务变更始终委派给子 Agent。</p>
                        </div>
                      </div>
                      {props.board && !form.ID && (
                        <div className="bb-auto">
                          <LayoutDashboard size={18} />
                          <span>
                            <strong>自动创建同名台面，子会话自动加入。</strong>
                          </span>
                        </div>
                      )}
                      {!auto && !cfg.Source && (
                        <>
                          <div className="review-row">
                            <button
                              className={role === 'Host' ? 'active' : ''}
                              onClick={() => tab('Host')}
                            >
                              主控 Agent
                            </button>
                            <button
                              className={role === 'Worker' ? 'active' : ''}
                              onClick={() => tab('Worker')}
                            >
                              子 Agent
                            </button>
                          </div>
                          {role === 'Worker' && (
                            <label>
                              补充提示词
                              <textarea
                                value={form[role].Prompt}
                                onChange={(e) =>
                                  edit({
                                    ...form,
                                    [role]: { ...form[role], Prompt: e.target.value },
                                  })
                                }
                              />
                            </label>
                          )}
                          {role === 'Host' ? (
                            <>
                              <div className="grant-summary">
                                <Database size={18} />
                                <div>
                                  <b>主控 MCP 工具</b>
                                  <small>
                                    {form.Tools?.length
                                      ? form.Tools.slice(0, 2)
                                          .map((t) => t.Name)
                                          .join('、') +
                                        ' · ' +
                                        form.Tools.length +
                                        ' 项'
                                      : '未选择 · 仅使用内置编排工具'}
                                  </small>
                                </div>
                                <button
                                  disabled={!form.Program}
                                  onClick={() => showTools('create')}
                                >
                                  {form.Tools?.length ? '管理工具' : '选择工具'}
                                </button>
                              </div>
                              <small>仅影响此 Bot 的主对话，不更改原生配置。</small>
                            </>
                          ) : (
                            <small>子 Agent 沿用本机原生权限，不继承主控工具授权。</small>
                          )}
                        </>
                      )}
                    </>
                  )}
                </details>
              </>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
          <div className="review-actions">
            <button
              disabled={busy}
              onClick={() => {
                if (preview) review(undefined)
                else {
                  edit(undefined)
                  setEditingWork(false)
                }
              }}
            >
              {preview ? '返回修改' : '取消'}
            </button>
            <button
              className="primary"
              disabled={
                busy ||
                !form.Name.trim() ||
                !form.Program ||
                (!form.ID && !cfg.Instruction.trim()) ||
                (auto && (!form.ID || editingWork) && !cfg.Source)
              }
              onClick={save}
            >
              {preview
                ? '确认并启用'
                : auto && (!form.ID || editingWork)
                  ? '核对并创建'
                  : form.ID
                    ? '保存'
                    : form.Tools?.length || cfg.Server
                      ? '创建并授权'
                      : '创建'}
            </button>
          </div>
        </Dialog>
      )}
      {modelEditor === 'new' && form && (
        <BotModels
          bot={form}
          hosts={hostChoices}
          channels={[...(programs.length ? ['codex'] : []), ...candidate]}
          close={() => setModelEditor(undefined)}
          save={async (selection) => {
            const changed =
              selection.Program !== form.Program || selection.HostAgent !== form.HostAgent
            if (changed) configure({ ...cfg, Source: '', Server: '' })
            edit({ ...form, ...selection, Tools: changed ? [] : form.Tools })
            setModelEditor(undefined)
          }}
        />
      )}
      {modelEditor === 'manage' && bot && (
        <BotModels
          key={bot.ID}
          bot={bot}
          channels={[...(programs.length ? ['codex'] : []), ...candidate]}
          close={() => setModelEditor(undefined)}
          proactive={!!activeWork}
          save={saveExecution}
        />
      )}
      {feedback && (
        <div className="exec-toast" role="status">
          {feedback}
        </div>
      )}
      {confirmConfig && bot && (
        <Dialog title="核对配置变更" busy={busy} close={() => confirmChange(undefined)}>
          <div className="exec-prior">
            当前主控模型　{bot.HostModel || '沿用 Agent 设置'}
            <br />
            当前执行者　{agentNames[bot.Binding?.Agent || bot.HostAgent || 'codex']} ·{' '}
            {activeWork?.Scope.WorkerModels?.join('、') || '沿用 Agent 设置'}
            <br />
            下方为变更后的范围。现有任务不改派，超出新范围的后续操作需要重新核对。
          </div>
          {confirmConfig.trust && (
            <div className="exec-prior exec-trust">
              <b>确认信任此项目并开启自主执行</b>
              <p>
                {project?.Directory} ·{' '}
                {
                  agentNames[
                    confirmConfig.trust.Binding?.Agent || confirmConfig.trust.HostAgent || 'codex'
                  ]
                }
              </p>
              <p>{confirmConfig.trust.Binding?.Program || confirmConfig.trust.Program}</p>子 Agent
              可自动执行命令，可能访问工作区外文件、网络和本机凭据。Worktree 只隔离项目改动。Git
              交付仍按任务授权，完全权限下需依靠账号和服务端保护限制实际操作。
            </div>
          )}
          {confirmConfig.scope && (
            <ScopeCard scope={confirmConfig.scope} project={project?.Name ?? ''} />
          )}
          {error && <p role="alert">{error}</p>}
          <div className="review-actions">
            <button disabled={busy} onClick={() => confirmChange(undefined)}>
              取消
            </button>
            <button
              disabled={busy}
              className="primary"
              onClick={() => void saveExecution({}, confirmConfig.request)}
            >
              确认并应用
            </button>
          </div>
        </Dialog>
      )}
      {picker === 'create' && form && (
        <ToolPicker
          bot={form}
          project={projects.find((p) => p.ID === form.ProjectID)?.Name ?? ''}
          close={() => showTools('')}
          save={async (Tools) => {
            edit({ ...form, Tools })
            showTools('')
          }}
        />
      )}
      {picker === 'manage' && bot && (
        <ToolPicker
          key={bot.ID}
          bot={bot}
          project={projects.find((p) => p.ID === bot.ProjectID)?.Name ?? ''}
          close={() => showTools('')}
          save={async (tools) => {
            const updated = await host<ProjectBot>('SaveBotTools', bot.ID, bot.Revision, tools)
            list((rows) => rows.map((b) => (b.ID === updated.ID ? updated : b)))
            showTools('')
          }}
        />
      )}
      {picker === 'history' && (
        <ToolHistory messages={conversation?.Messages ?? []} close={() => showTools('')} />
      )}
      {form && permissions && <BotRoles close={() => explain(false)} />}
    </main>
  )
}
