import { listProject } from '../client/catalog.js'
import { settingsChanges, type SettingsDraft } from '../client/settings.js'
import { useAttention } from './Focus.js'
import { requestKey } from '../client/attention.js'
import { currentBot } from '../client/bots.js'
import {
  allModels,
  secondModel,
  agentFor,
  automaticModel,
  isAutomatic,
  type Agent,
} from '../client/agents.js'
import {
  proposalCommand,
  permissionCommand,
  type Permission,
  type Proposal,
} from '../client/review.js'
import { useRef, useState } from 'react'
import type { openWorkspace } from '../client/workspace.js'
import type {
  Project,
  SpaceOperation,
  Session,
  Snapshot,
  Command,
  Pending,
  RelayInput,
} from '../contracts/argus.js'
import type { Preferences } from '../contracts/local.js'

type Workspace = Awaited<ReturnType<typeof openWorkspace>>
type Draft = { text: string; model: string; isolated?: boolean }
type DraftSelection = {
  start: number
  end: number
  direction: HTMLTextAreaElement['selectionDirection']
  scrollTop: number
}
type Panel =
  | 'profile'
  | 'settings'
  | 'picker'
  | 'projects'
  | 'inbox'
  | 'space'
  | 'search'
  | 'projectName'
  | 'rename'
  | null
class Rejected extends Error {}
class Unverified extends Error {
  constructor(readonly command: Command) {
    super('操作结果待核实，未自动重发。')
  }
}
export { requestKey } from '../client/attention.js'

export function useNavigation(
  workspace: Workspace,
  state: Snapshot,
  online: boolean,
  covers: (seq: number) => Promise<boolean>,
) {
  const [prefs, setPrefs] = useState(() => workspace.preferences)
  const [setup, setSetup] = useState(
    () => state.codex.status !== 'connected' && !state.projects.length,
  )
  // Ephemeral editing state stays in this window alongside drafts.
  const [selections] = useState(() => new Map<string, DraftSelection>())
  const [expandedTools] = useState(() => new Set<string>())
  const [historyProject, showHistory] = useState('')
  const [bot, openBot] = useState(false)
  const botId = currentBot(state).id
  const [botDrafts, setBotDrafts] = useState<Record<string, string>>({})
  const botText = botDrafts[botId] ?? ''
  function editBot(next: string | ((old: string) => string)) {
    setBotDrafts((d) => ({ ...d, [botId]: typeof next === 'string' ? next : next(d[botId] ?? '') }))
  }
  const [panel, show] = useState<Panel>(null)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [stopping, setStopping] = useState(false)
  const [choices, setChoices] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [unverified, setUnverified] = useState<Command | null>(null)
  const [reload, setReload] = useState(false)
  const [drafting, setDrafting] = useState(
    () =>
      !prefs.lastSessionId && !state.sessions.some((s) => listProject(s) === prefs.lastProjectId),
  )
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [folded, fold] = useState<Set<string>>(() => {
    const current = state.sessions.find((s) => s.id === prefs.lastSessionId)
    const active = current ? listProject(current) : prefs.lastProjectId
    return new Set(state.projects.filter((p) => p.id !== active).map((p) => p.id))
  })
  const project = state.projects.find((p) => p.id === prefs.lastProjectId) ?? state.projects[0]
  const sessions = state.sessions.filter((s) => listProject(s) === project?.id)
  const session = state.sessions.find(
    (s) => s.id === prefs.lastSessionId && s.projectId === prefs.lastProjectId,
  )
  const key = session?.id ?? project?.id ?? ''
  const models = allModels(state)
  const { status } = state.codex
  const connected = status === 'connected'
  const model =
    session?.modelId ??
    drafts[key]?.model ??
    (state.desktop?.defaultModel || prefs.lastModelId || models[0] || '')
  const [efforts, setEfforts] = useState<Record<string, string>>({})
  const effortKey = JSON.stringify([key, model])
  const effort = efforts[effortKey]
  function setEffort(value: string) {
    setEfforts((old) => ({ ...old, [effortKey]: value }))
  }
  const text = drafts[key]?.text ?? ''
  const isolated = drafts[key]?.isolated ?? state.desktop?.isolated ?? false
  const blocked = !connected
    ? '请先接入 Codex'
    : !models.length
      ? 'Codex 暂无可用模型'
      : !isAutomatic(model) && !models.includes(model)
        ? '原模型不可用'
        : !online
          ? '等待连接恢复'
          : session?.planPausedUntil
            ? '发送已暂停'
            : ''
  const disabled = busy || reload || !!unverified
  const canSend =
    !disabled &&
    !session?.assignment &&
    !blocked &&
    !!text.trim() &&
    !!project &&
    session?.status !== 'running' &&
    session?.status !== 'waiting'
  const attention = useAttention(state, session?.id, prefs.continuousSummary)
  const [adjustments, setAdjustments] = useState<Record<string, string>>({})
  function editAdjustment(p: Proposal, text: string) {
    setAdjustments((old) => {
      const updated = { ...old }
      if (text) updated[requestKey(p)] = text
      else delete updated[requestKey(p)]
      return updated
    })
  }
  const [inboxStart, startInbox] = useState('')
  const close = () => {
    startInbox('')
    show(null)
  }
  function reviewInbox(key: string) {
    startInbox(key)
    show('inbox')
  }
  const pick = () => {
    if (!disabled) show('picker')
  }
  const agent = () => {
    if (!disabled) {
      setError('')
      setSetup(true)
    }
  }
  function toggle(id: string) {
    fold((old) => {
      const next = new Set(old)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  function expand(id: string) {
    fold((old) => {
      const next = new Set(old)
      next.delete(id)
      return next
    })
  }

  async function change(work: () => Promise<void>, keepPanel = false) {
    if (lock.current || reload || unverified) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await work()
      if (!keepPanel) close()
    } catch (cause) {
      if (cause instanceof Unverified) {
        setUnverified(cause.command)
        setSetup(false)
        setError(cause.message)
      } else if (cause instanceof Rejected) {
        setError(cause.message)
        if (
          panel === 'picker' ||
          panel === 'projects' ||
          panel === 'projectName' ||
          panel === 'rename'
        )
          return
      } else {
        setReload(true)
        setError('未能确认本地保存结果，请重新加载工作区核对。')
      }
      if (!(keepPanel && panel === 'inbox')) close()
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  async function dispatch(input: Command) {
    if (!online) throw new Rejected('连接中断，请重新连接。')
    const result = await workspace.port.dispatch(input).catch(() => {
      throw new Unverified(input)
    })
    if (result.ok) {
      if (result.value.commandId !== input.commandId || !(await covers(result.value.seq)))
        throw new Unverified(input)
      return result.value
    }
    if (result.error.code === 'STORAGE_UNAVAILABLE' || result.error.code === 'OFFLINE')
      throw new Unverified(input)
    throw new Rejected(result.error.message)
  }
  async function inspect() {
    if (!unverified || lock.current) return
    lock.current = true
    setBusy(true)
    try {
      const { receipt, seq } = await workspace.inspect(unverified)
      if (!(await covers(seq))) throw new Error()
      setUnverified(null)
      setError(
        receipt
          ? '已核对，操作已记录。请查看原会话。'
          : '未查到操作记录，已保留输入，请检查后再提交。',
      )
      if (receipt && 'text' in unverified && 'sessionId' in unverified) {
        const { sessionId, text } = unverified
        setDrafts((old) => {
          if (old[sessionId]?.text.trim() !== text) return old
          const next = { ...old }
          delete next[sessionId]
          return next
        })
      }
    } catch {
      setError('操作结果仍待核实。请恢复连接后再核对。')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  async function save(patch: Partial<Preferences>) {
    await workspace.savePreferences({ ...workspace.preferences, ...patch })
    setPrefs(workspace.preferences)
  }
  function connect(lastModelId: string) {
    void change(async () => {
      await dispatch({ type: 'connect', commandId: crypto.randomUUID() })
      if (!prefs.lastModelId || (!project && !session)) await save({ lastModelId })
      setSetup(false)
    })
  }
  function choose(p: Project, draft = false) {
    void change(async () => {
      const opened = await dispatch({
        type: 'openProject',
        path: p.path,
        commandId: crypto.randomUUID(),
      })
      if (opened.projectId !== p.id) throw new Rejected('目录已变化，请重新选择。')
      await save({
        lastProjectId: p.id,
        lastSessionId: '',
        lastModelId: drafts[p.id]?.model ?? (prefs.lastModelId || models[0] || ''),
      })
      expand(p.id)
      openBot(false)
      showHistory('')
      setDrafting(draft)
    })
  }
  function locate(s: Session) {
    void change(async () => {
      if (!state.projects.some((p) => p.id === s.projectId)) throw new Rejected('未找到所属项目。')
      await save({ lastProjectId: s.projectId, lastSessionId: s.id, lastModelId: s.modelId })
      openBot(false)
      expand(listProject(s))
      setDrafting(false)
    })
  }
  function newDraft(p = project) {
    if (!p) return pick()
    if (!bot && project?.id === p.id && drafting && !session) {
      document.querySelector('textarea')?.focus()
      return
    }
    choose(p, true)
  }
  function setIsolated(isolated: boolean) {
    setDrafts((old) => ({ ...old, [key]: { text, model, isolated } }))
  }
  function edit(value: string) {
    setDrafts((old) => ({ ...old, [key]: { ...old[key], text: value, model } }))
  }
  function select(next: string) {
    if (session) return
    void change(async () => {
      await save({ lastModelId: next })
      setDrafts((old) => ({ ...old, [key]: { ...old[key], text, model: next } }))
    })
  }
  function clearSent(id: string, sent = text) {
    setDrafts((old) => {
      if (old[id]?.text !== sent) return old
      const next = { ...old }
      delete next[id]
      return next
    })
  }
  function send() {
    if (!canSend || !project) return
    void change(async () => {
      let id = session?.id
      if (!id && isAutomatic(model)) {
        const created = await dispatch({
          type: 'startAuto',
          ...(isolated ? { isolated: true } : {}),
          agentId: agentFor(model),
          commandId: crypto.randomUUID(),
          projectId: project.id,
          text: text.trim(),
        })
        if (!created.sessionId || created.projectId !== project.id) throw new Error()
        await save({
          lastProjectId: project.id,
          lastSessionId: created.sessionId,
          lastModelId: model,
        })
        setDrafts((old) => ({ ...old, [key]: { text: '', model } }))
        setDrafting(false)
        expand(project.id)
        return
      }
      if (!id) {
        const created = await dispatch({
          type: 'createSession',
          ...(isolated ? { isolated: true } : {}),
          commandId: crypto.randomUUID(),
          projectId: project.id,
          modelId: model,
        })
        if (!created.sessionId || created.projectId !== project.id) throw new Error()
        id = created.sessionId
        await save({ lastProjectId: project.id, lastSessionId: id, lastModelId: model })
        const target = id
        if (effort)
          setEfforts((old) => ({
            ...old,
            [effortKey]: '',
            [JSON.stringify([target, model])]: effort,
          }))
        setDrafts((old) => ({ ...old, [key]: { text: '', model }, [target]: { text, model } }))
        setDrafting(false)
        expand(project.id)
      }
      const sessionId = id
      await dispatch({
        type: 'send',
        commandId: crypto.randomUUID(),
        sessionId,
        previousTurnId: session?.turnId ?? null,
        text: text.trim(),
      })
      clearSent(sessionId)
    })
  }
  function decidePermission(request: Permission, decision: 'allowOnce' | 'deny') {
    const source = state.sessions.find((s) => s.id === request.sessionId)
    void change(async () => {
      const command = source && permissionCommand(source, request, decision, crypto.randomUUID())
      if (!command) throw new Rejected('命令信息已更新，请重新核对。')
      await dispatch(command)
    }, true)
  }
  function decideProposal(p: Proposal, decision: 'approve' | 'reject' | { note: string }) {
    const source = state.sessions.find((s) => s.id === p.sessionId)
    const project =
      source?.workspace ?? state.projects.find((project) => project.id === source?.projectId)
    void change(async () => {
      const command =
        source && project && proposalCommand(source, project, p, decision, crypto.randomUUID())
      if (!command) throw new Rejected('当前方案信息已变化，请重新核对。')
      await dispatch(command)
      editAdjustment(p, '')
    }, true)
  }
  function generateReport() {
    if (!session?.turnId || blocked) return
    const { id: sessionId, turnId: previousTurnId } = session
    void change(async () => {
      await dispatch({
        type: 'generateReport',
        commandId: crypto.randomUUID(),
        sessionId,
        previousTurnId,
      })
    })
  }
  async function copyReportPath(sessionId: string, reportId: string) {
    if (lock.current || unverified || reload || !online) return ''
    lock.current = true
    setBusy(true)
    try {
      const result = await dispatch({
        type: 'copyReportPath',
        commandId: crypto.randomUUID(),
        sessionId,
        reportId,
      })
      return result.sessionId === sessionId ? (result.path ?? '') : ''
    } catch (cause) {
      if (cause instanceof Unverified) {
        setUnverified(cause.command)
        setError(cause.message)
        close()
      }
      return ''
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function requestStop(type: 'stop' | 'endAuto') {
    if (!session?.turnId || session.status !== 'running') return
    const { id: sessionId, turnId } = session
    void change(async () => {
      setStopping(true)
      try {
        await dispatch({ type, commandId: crypto.randomUUID(), sessionId, turnId })
      } finally {
        setStopping(false)
      }
    })
  }
  function retry() {
    if (
      !session ||
      blocked ||
      session.phase !== 'analysis' ||
      !['stopped', 'failed'].includes(session.status)
    )
      return
    const original = [...session.messages]
      .reverse()
      .find((m) => m.role === 'user' && !m.guidance && !m.answer)
    if (original)
      void change(async () => {
        await dispatch({
          type: 'send',
          commandId: crypto.randomUUID(),
          sessionId: session.id,
          previousTurnId: session.turnId,
          text: original.text,
        })
      })
  }
  function submitAddition(type: 'enqueue' | 'steer') {
    if (!session?.turnId || session.status !== 'running' || blocked || !text.trim()) return
    const { id: sessionId, turnId } = session
    void change(async () => {
      const ref = { commandId: crypto.randomUUID(), sessionId, turnId, text: text.trim() }
      await dispatch(type === 'enqueue' ? { ...ref, type: 'enqueue' } : { ...ref, type: 'steer' })
      clearSent(sessionId)
    })
  }
  async function updateQueue(
    itemId: string,
    update: { type: 'editQueued'; text: string } | { type: 'moveQueued'; destination: string },
  ) {
    if (!session) return false
    let ok = false
    await change(async () => {
      await dispatch({ ...update, commandId: crypto.randomUUID(), sessionId: session.id, itemId })
      ok = true
    })
    return ok
  }
  function queueAction(type: 'steer' | 'removeQueued' | 'resumeQueue', itemId?: string) {
    if (!session?.turnId) return
    const ref = { sessionId: session.id, turnId: session.turnId, commandId: crypto.randomUUID() }
    void change(async () => {
      if (type === 'resumeQueue') await dispatch({ ...ref, type })
      else if (itemId)
        await dispatch(
          type === 'steer'
            ? { ...ref, type, itemId }
            : { commandId: ref.commandId, sessionId: ref.sessionId, type, itemId },
        )
    })
  }
  function chooseOption(p: Pending, optionId: string) {
    setChoices((old) => ({ ...old, [requestKey(p)]: optionId }))
  }
  function answer(p: Pending) {
    const key = requestKey(p)
    const optionId = choices[key]
    if (p.kind !== 'question' || !optionId || !online) return
    const { sessionId, turnId, requestId, revision } = p
    void change(async () => {
      await dispatch({
        type: 'answer',
        commandId: crypto.randomUUID(),
        sessionId,
        turnId,
        requestId,
        revision,
        optionId,
        replyOnly: true,
      })
      setChoices((old) => {
        const next = { ...old }
        delete next[key]
        return next
      })
    }, true)
  }
  function botAction(
    c:
      | Omit<Extract<Command, { type: 'relayProject' }>, 'commandId'>
      | Omit<Extract<Command, { type: 'relayPace' }>, 'commandId'>
      | Omit<Extract<Command, { type: 'relayRelease' }>, 'commandId'>
      | Omit<Extract<Command, { type: 'createBot' }>, 'commandId'>
      | Omit<Extract<Command, { type: 'chooseBot' }>, 'commandId'>
      | Omit<Extract<Command, { type: 'saveExamples' }>, 'commandId'>,
    done?: () => void,
  ) {
    void change(async () => {
      await dispatch({ ...c, commandId: crypto.randomUUID() })
      done?.()
    })
  }
  function projectVisibility(projectId: string, hidden: boolean) {
    void change(async () => {
      await dispatch({
        type: 'projectVisibility',
        projectId,
        hidden,
        commandId: crypto.randomUUID(),
      })
    }, true)
  }
  function projectName(
    name: string,
    icon: Project['icon'],
    path?: string,
    projectId?: string,
    done?: () => void,
  ) {
    void change(async () => {
      const r = await dispatch({
        type: 'projectName',
        icon,
        path,
        projectId,
        name,
        commandId: crypto.randomUUID(),
      })
      if (!r.projectId) throw new Error()
      if (done) return done()
      await save({ lastProjectId: r.projectId, lastSessionId: '' })
      expand(r.projectId)
      setDrafting(false)
      openBot(false)
    }, !!done)
  }
  function postBot(
    items: RelayInput[],
    done: () => void,
    automatic = false,
    worker: Agent = 'codex',
    remainder = '',
  ) {
    const original = botText.trim()
    const input = items.length ? items.map((row) => row.source).join('\n') : original
    if (!input || !models[0]) return
    const modelId = automatic
      ? automaticModel(worker)
      : worker === 'opencode'
        ? secondModel
        : state.codex.models.includes(prefs.lastModelId)
          ? prefs.lastModelId
          : models[0]
    void change(async () => {
      await dispatch({
        type: 'relaySubmit',
        ...(items.some((item) => !item.projectId) ? { deferUnassigned: true } : {}),
        botId,
        text: input,
        modelId,
        items,
        commandId: crypto.randomUUID(),
      })
      editBot((old) => (old.trim() === original ? remainder : old))
      done()
    })
  }
  function commit(
    plan?: import('../contracts/argus.js').CommitPlan,
    done?: () => void,
    saveOnly = false,
  ) {
    if (!session?.turnId) return
    const previousTurnId = session.turnId
    void change(async () => {
      await dispatch({
        type: 'quickCommit',
        sessionId: session.id,
        previousTurnId,
        commandId: crypto.randomUUID(),
        ...(plan ? { plan } : {}),
        ...(saveOnly ? { saveOnly: true } : {}),
      })
      done?.()
    })
  }
  function manageSpace(
    projectId: string,
    ids: string[],
    operation: SpaceOperation,
    done: (text: string) => void,
  ) {
    void change(async () => {
      const receipt = await dispatch({
        type: 'manageSpace',
        projectId,
        ids,
        ...operation,
        commandId: crypto.randomUUID(),
      })
      const count = receipt.affected ?? 0
      const removed = receipt.reclaimed ?? 0
      const result = operation.action === 'restore' ? '已恢复 ' : '已归档 '
      const detail =
        operation.action === 'cleanup'
          ? ' · 清理 ' + removed + ' 个模拟工作区 · 保留 ' + (count - removed) + ' 个'
          : operation.action === 'archive'
            ? ' · 工作区已保留'
            : ''
      done(result + count + ' 个会话' + detail)
    }, true)
  }
  function editSession(
    s: Session,
    update: { title: string } | { listProjectId: string },
    done: () => void,
  ) {
    void change(async () => {
      const ref = { sessionId: s.id, commandId: crypto.randomUUID() }
      if ('title' in update) await dispatch({ type: 'sessionTitle', ...ref, ...update })
      else {
        await dispatch({ type: 'listSession', ...ref, ...update })
        expand(update.listProjectId)
      }
      done()
    })
  }
  function organize(
    ids: string[],
    action: Extract<Command, { type: 'organize' }>['action'],
    done: () => void,
  ) {
    void change(async () => {
      await dispatch({ type: 'organize', ids, action, commandId: crypto.randomUUID() })
      if (action === 'moveIn') {
        const moved = state.sessions.find((s) => s.id === ids[0])
        if (moved) expand(moved.projectId)
      }
      if (action === 'history' && session && ids.includes(session.id)) {
        await save({ lastProjectId: session.projectId, lastSessionId: '' })
        setDrafting(false)
        showHistory(session.projectId)
        expand(session.projectId)
      }
      done()
    })
  }
  function historyDraft(s: Session) {
    const draft = drafts[s.id]?.text ?? ''
    return {
      text: draft,
      edit(value: string) {
        setDrafts((old) => ({ ...old, [s.id]: { text: value, model: s.modelId } }))
      },
      send(done: () => void) {
        if (!s.history || !draft.trim() || !online) return
        void change(async () => {
          const receipt = await dispatch({
            type: 'send',
            commandId: crypto.randomUUID(),
            sessionId: s.id,
            previousTurnId: s.turnId,
            text: draft.trim(),
            fromHistory: { projectId: s.projectId, agentId: s.agentId, threadId: s.threadId },
          })
          if (receipt.sessionId !== s.id || !receipt.turnId) throw new Error()
          clearSent(s.id, draft)
          done()
          await save({ lastSessionId: s.id, lastProjectId: s.projectId, lastModelId: s.modelId })
          openBot(false)
          setDrafting(false)
          expand(s.projectId)
        })
      },
    }
  }
  function handoff(agentId: Agent, note: string, existing?: Session) {
    if (!session?.turnId) return
    const previousTurnId = session.turnId
    void change(async () => {
      const target = await dispatch({
        type: 'handoff',
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(existing?.turnId
          ? { target: { sessionId: existing.id, previousTurnId: existing.turnId } }
          : {}),
        sessionId: session.id,
        previousTurnId,
        agentId,
        commandId: crypto.randomUUID(),
      })
      if (!target.sessionId || target.projectId !== session.projectId) throw new Error()
      await save({
        lastProjectId: session.projectId,
        lastSessionId: target.sessionId,
        lastModelId:
          existing?.modelId ?? (agentId === 'opencode' ? secondModel : state.codex.models[0]!),
      })
      expand(session.projectId)
      setDrafting(false)
    })
  }
  function resumeAuto(sessionId: string) {
    void change(async () => {
      await dispatch({ type: 'resumeAuto', sessionId, commandId: crypto.randomUUID() })
    })
  }
  async function applySettings(original: SettingsDraft, draft: SettingsDraft, leave: boolean) {
    let ok = false
    await change(async () => {
      const patch = { theme: draft.theme, continuousSummary: draft.continuousSummary }
      const commands = settingsChanges(original, draft)
      if (commands.length) {
        const seq = await workspace.saveSettings({ ...workspace.preferences, ...patch }, commands)
        if (!(await covers(seq))) throw new Error()
        setPrefs(workspace.preferences)
      } else await save(patch)
      if (original.desktop.defaultModel !== draft.desktop.defaultModel) {
        setDrafts((old) =>
          Object.fromEntries(
            Object.entries(old).filter(
              ([id, item]) => item.text || !state.projects.some((p) => p.id === id),
            ),
          ),
        )
      }
      ok = true
    }, !leave)
    return ok
  }
  function resumeBot() {
    void change(async () => {
      await dispatch({ type: 'relayResume', commandId: crypto.randomUUID() })
    })
  }
  return {
    bot,
    botText,
    editBot,
    botAction,
    projectName,
    projectVisibility,
    postBot,
    applySettings,
    commit,
    archiveBoardCard: (projectId: string, id: string) =>
      dispatch({
        type: 'manageSpace',
        projectId,
        ids: [id],
        action: 'archive',
        commandId: crypto.randomUUID(),
      }),
    manageSpace,
    organize,
    editSession,
    historyDraft,
    attention,
    reviewInbox,
    inboxStart,
    historyProject,
    showHistory,
    handoff,
    resumeBot,
    resumeAuto,
    openBot,
    decidePermission,
    decideProposal,
    adjustments,
    editAdjustment,
    state,
    generateReport,
    copyReportPath,
    unverified,
    inspect,
    online,
    stop: () => requestStop('stop'),
    endAuto: () => requestStop('endAuto'),
    stopping,
    retry,
    choices,
    selections,
    expandedTools,
    chooseOption,
    answer,
    queueAction,
    updateQueue,
    effort,
    setEffort,
    submitAddition,
    prefs,
    project,
    session,
    sessions,
    setup,
    panel,
    show,
    busy,
    disabled,
    error,
    reload,
    connected,
    blocked,
    model,
    text,
    canSend,
    folded,
    drafting,
    close,
    pick,
    agent,
    toggle,
    connect,
    choose,
    locate,
    newDraft,
    edit,
    isolated,
    setIsolated,
    select,
    send,
    clearDetectionError: () => {
      if (!reload && !unverified) setError('')
    },
    leaveSetup: () => {
      setSetup(false)
      if (!reload && !unverified) setError('')
    },
    configure: (patch: Partial<Preferences>) => void change(() => save(patch)),
  }
}
export type Navigation = ReturnType<typeof useNavigation>
