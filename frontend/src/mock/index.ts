import { independent } from '../client/catalog.js'
import { performanceSample } from './performance.js'
import { captureOrigin } from '../client/handoff-history.js'
import { currentChoice, handoffContext, handoffText } from '../client/handoff.js'
import { batchOverview } from '../client/overview.js'
import { baseProfile, currentBot, profiles } from '../client/bots.js'
import { actionKey, submission, planError, commitReceipt } from '../client/actions.js'
import { archiveReason, cleanupReason } from '../client/space.js'
import {
  agentFor,
  allModels,
  secondModel,
  modelsFor,
  automaticModel,
  isAutomatic,
  type Agent,
} from '../client/agents.js'
import { inspectPool, poolFor } from '../client/pool.js'
import { markdownPath, relayTasks, sourceFor, progress } from '../client/relay.js'
import { reportFor } from '../client/review.js'
import { performanceFiles, loginFiles, linkSample } from './attachments.js'
import { summary, followup, guidance } from './replies.js'
import { contractVersion } from '../contracts/argus.js'
import type {
  ArgusPort,
  ArgusEvent,
  Command,
  FailureCode,
  PoolSettings,
  Pending,
  Receipt,
  RelayTask,
  RequestRef,
  Result,
  Session,
  Snapshot,
  Verification,
  TransferInfo,
  Message,
} from '../contracts/argus.js'
import { diff, parts, plan, projects, quotaSample } from './fixture.js'
export { projects } from './fixture.js'

type Clock = { reply?: string[]; sent: number; answer?: string; base: string }
type RecordEntry = { fingerprint: string; receipt: Receipt }
interface Checkpoint {
  snapshot: Snapshot
  serial: number
  clocks: Record<string, Clock>
  commands: [string, RecordEntry][]
}
const ok = <T>(value: T): Result<T> => ({ ok: true, value })
const fail = (code: FailureCode, message: string): Result<never> => ({
  ok: false,
  error: { code, message },
})
const offline = () => fail('OFFLINE', '连接中断，请重连并核对当前状态。')
const blank = (): Verification => ({ status: 'notRun', output: '尚未请求验证。' })
const stale = () => fail('STALE_REQUEST', '请求已更新或不属于当前会话，请刷新。')
const matches = (p: Pending | null, c: RequestRef) =>
  p &&
  p.sessionId === c.sessionId &&
  p.turnId === c.turnId &&
  p.requestId === c.requestId &&
  p.revision === c.revision
const validPath = (path: string) =>
  path.trim().replaceAll('/', '\\').replace(/\\+$/, '').toLowerCase()

export interface MockOptions {
  checkpoint?: string
  pauseQueues?: boolean
  agentStatus?: Snapshot['codex']['status']
  models?: string[]
  verification?: 'passed' | 'failed'
}

// Only expose .port to the UI. The other methods drive repeatable test scenarios.
export function createMock(options: MockOptions = {}) {
  const db: Checkpoint =
    options.checkpoint !== undefined
      ? JSON.parse(options.checkpoint)
      : {
          snapshot: {
            version: contractVersion,
            mode: 'mock',
            seq: 0,
            codex: {
              status: options.agentStatus ?? 'available',
              models: [...(options.models ?? ['GPT-5.4', 'GPT-5.3-Codex'])],
            },
            projects: [],
            sessions: [],
          },
          serial: 0,
          clocks: {},
          commands: [],
        }
  const state = db.snapshot
  if (state.version !== contractVersion || state.mode !== 'mock') throw Error('不支持的 Mock 快照')
  if (options.pauseQueues) for (const s of state.sessions) if (s.queue?.length) s.queuePaused = true
  if (
    options.pauseQueues &&
    state.relay &&
    relayTasks(state).some((t) => t.projectId && !t.sessionId)
  ) {
    state.relay.paused = true
    for (const task of relayTasks(state)) delete task.release
  }
  if (options.pauseQueues)
    for (const s of state.sessions) if (s.assignment) s.assignment.paused = true
  const receipts = new Map(db.commands)
  const fingerprintOf = (command: Command) =>
    JSON.stringify(command, (_, v) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((key) => [key, v[key]]),
          )
        : v,
    )
  const listeners = new Set<(e: ArgusEvent) => void>()
  let online = true
  let pathAvailable = true
  const next = (prefix: string) => prefix + '-' + ++db.serial
  const find = (id: string) => state.sessions.find((s) => s.id === id)
  const projectOf = (s: Session) => s.workspace ?? state.projects.find((p) => p.id === s.projectId)!
  function append(s: Session, role: Session['messages'][number]['role'], text: string) {
    const message: Message = { id: next('message'), role, text }
    s.messages.push(message)
    return message
  }
  function emit(event: ArgusEvent) {
    if (!online) return
    for (const listener of listeners) {
      queueMicrotask(() => {
        if (online && listeners.has(listener)) listener(structuredClone(event))
      })
    }
  }
  // Baseline old snapshots without inventing timestamps for pre-existing tasks.
  const lastStage = new WeakMap<RelayTask, string>()
  function captureStages(record: boolean) {
    for (const batch of state.relay?.batches ?? []) {
      for (const { task, label } of batchOverview(state, batch).rows) {
        if (lastStage.get(task) === label) continue
        lastStage.set(task, label)
        if (record) {
          const events = (task.activity ??= [])
          events.push({ seq: state.seq + 1, at: Date.now(), label })
          if (events.length > 12) events.shift()
        }
      }
    }
  }
  captureStages(false)
  function changed(s?: Session) {
    if (s) state.sessions = [s, ...state.sessions.filter((other) => other.id !== s.id)]
    if (s && s.status !== 'running') pump()
    captureStages(true)
    emit({ type: 'state.changed', seq: ++state.seq, ...(s ? { sessionId: s.id } : {}) })
  }
  function keepOutcome(s: Session, status: 'completed' | 'stopped' | 'failed') {
    const report = s.reports.at(-1)
    if (s.phase !== 'repair' || !report || !s.turnId) return
    s.outcomes.push(
      structuredClone({
        turnId: s.turnId,
        reportId: report.id,
        reportVersion: report.version,
        baseRevision: report.baseRevision,
        status,
        changes: s.changes,
        verification: s.verification,
      }),
    )
  }
  function interruptReport(s: Session) {
    if (s.preparingReport) s.reportInterrupted = true
    delete s.preparingReport
  }
  function abort(s: Session, message: string) {
    interruptReport(s)
    keepOutcome(s, 'failed')
    if (s.queue?.length) s.queuePaused = true
    s.status = 'failed'
    s.pending = null
    append(s, 'system', message)
    changed(s)
  }
  function ref(s: Session): RequestRef {
    return { sessionId: s.id, turnId: s.turnId!, requestId: next('request'), revision: 1 }
  }
  function propose(s: Session, note?: string) {
    const clock = db.clocks[s.id]!
    if (clock.base !== projectOf(s).baseRevision) return abort(s, '基线已变化，请重新分析。')
    delete s.preparingReport
    delete s.reportInterrupted
    const report = plan(s, projectOf(s), clock.answer === 'split')
    const previous = s.pending?.kind === 'proposal' ? s.pending : null
    if (previous)
      report.replaces = {
        reportId: previous.reportId,
        version: previous.reportVersion,
        ...(note ? { note } : {}),
      }
    s.reports.push(report)
    const task = relayTasks(state).find(
      (t) =>
        t.sessionId === s.id &&
        (previous ? t.reportId === previous.reportId : t.analysisTurnId === s.turnId),
    )
    if (task) task.reportId = report.id
    s.pending = {
      kind: 'proposal',
      ...ref(s),
      revision: report.version,
      reportId: report.id,
      reportVersion: report.version,
      baseRevision: report.baseRevision,
    }
    s.status = 'waiting'
    append(s, 'system', '报告 v' + report.version + ' 已生成，请确认修改范围。')
    changed(s)
  }

  function begin(s: Session, text: string, transfer?: TransferInfo) {
    delete s.reportInterrupted
    if (!s.turnId) s.title = text.trim().slice(0, 48)
    s.phase = 'analysis'
    s.status = 'running'
    s.turnId = next('turn')
    s.changes = []
    s.verification = blank()
    db.clocks[s.id] = { sent: 0, base: projectOf(s).baseRevision }
    const choice = transfer ? transfer.choice : currentChoice(s)
    if (choice) db.clocks[s.id]!.reply = followup(text, choice)
    const user = append(s, 'user', text)
    if (transfer) user.transfer = transfer
    if (transfer?.summaryOnly) {
      db.clocks[s.id]!.reply = [
        '移交摘要（模拟） · ' + transfer.prompt,
        transfer.analysis || '已保留原会话供核对。',
        '请核对摘要后发送下一步要求。',
      ]
      append(s, 'agent', '')
      return user
    }
    const links = linkSample(text, projectOf(s).name)
    const sample = performanceSample(text)
    if (sample) {
      db.clocks[s.id]!.reply = sample.reply
      s.messages.push({ id: next('message'), role: 'agent', text: '', ...sample.attachments })
    } else if (links) {
      db.clocks[s.id]!.reply = links.reply
      s.messages.push({ id: next('message'), role: 'agent', text: '', ...links.attachments })
    } else if (/代码文件|涉及哪些文件/.test(text)) {
      const login = /登录/.test(text)
      db.clocks[s.id]!.reply = login
        ? ['登录回调包含以下引用。', '只有第一份附带了源代码。']
        : ['首屏图片优先加载，其他图片继续懒加载。', '下面是组件和复测脚本的示例。']
      s.messages.push({
        id: next('message'),
        role: 'agent',
        text: '',
        sources: structuredClone(login ? loginFiles : performanceFiles),
      })
    } else if (/流程图|图表|代码示例|富文本|图像示例/.test(text)) {
      db.clocks[s.id]!.reply = ['登录回调分为三步。', '先核对身份，再关联账号，最后恢复页面。']
      append(s, 'tool', '整理登录回调与测试结果，数据来自本地模拟样例。')
      s.messages.push({
        id: next('message'),
        role: 'agent',
        text: '',
        rich: 'login-example',
        sources: structuredClone(loginFiles),
      })
    } else append(s, 'agent', '')
    return user
  }
  function removeQueued(s: Session, id: string) {
    s.queue = s.queue?.filter((item) => item.id !== id)
    if (!s.queue?.length) {
      delete s.queue
      delete s.queuePaused
    }
  }
  function startNext(s: Session) {
    const item = s.queue?.[0]
    if (!item || s.queuePaused) return
    if (state.codex.status !== 'connected' || !allModels(state).includes(s.modelId)) {
      s.queuePaused = true
      return
    }
    removeQueued(s, item.id)
    begin(s, item.text)
  }

  // One deterministic step. A blocked, stopped or finished turn cannot emit content.
  function tick(sessionId: string, expectedTurn?: string) {
    const s = find(sessionId)
    if (!s || s.status !== 'running' || !s.turnId || (expectedTurn && s.turnId !== expectedTurn))
      return
    const clock = db.clocks[s.id]!
    if (s.phase === 'analysis') {
      if (clock.answer && !clock.reply) return propose(s)
      const text = (clock.reply ?? parts)[clock.sent]
      if (text !== undefined) {
        const message = s.messages.at(-1)!
        message.text += text
        clock.sent++
        emit({
          type: 'text.delta',
          seq: ++state.seq,
          sessionId: s.id,
          turnId: s.turnId,
          messageId: message.id,
          text,
        })
        return
      }
      if (clock.reply) {
        s.status = 'completed'
        startNext(s)
        changed(s)
        return
      }
      append(s, 'tool', '只读检查 src/auth.ts，发现同邮箱账号。')
      if (relayTasks(state).some((t) => t.sessionId === s.id && t.analysisTurnId === s.turnId)) {
        append(s, 'system', '已完成只读分析。以下为登录示例，未读取外部文件。')
        return propose(s)
      }
      s.pending = {
        kind: 'question',
        ...ref(s),
        prompt: 'GitHub 登录遇到同邮箱账号，如何处理？',
        options: [
          { id: 'verify', label: '先验证邮箱，再关联账号' },
          { id: 'split', label: '创建独立账号' },
        ],
        recommendedId: 'verify',
      }
    } else {
      const report = s.reports.at(-1)!
      const project = projectOf(s)
      if (project.baseRevision !== report.baseRevision) return abort(s, '基线已变化，本轮未修改。')
      s.changes = diff(report, clock.answer === 'split')
      project.baseRevision = next('working')
      append(s, 'tool', '已模拟修改 ' + s.changes.length + ' 个文件。')
      s.pending = {
        kind: 'command',
        ...ref(s),
        command: 'pnpm test login',
        cwd: project.path,
        purpose: '验证同邮箱与取消登录场景',
        impact: '拟运行项目测试脚本，可能生成缓存。当前仅模拟。',
      }
    }
    s.status = 'waiting'
    changed(s)
  }

  function isolatedWorkspace(project: NonNullable<Session['workspace']>, id: string) {
    return { ...project, branch: 'argus/' + id, path: 'C:\\ArgusMock\\worktrees\\' + id }
  }
  function makeSession(projectId: string, modelId: string): Session {
    return {
      id: next('session'),
      threadId: next('thread'),
      projectId: projectId,
      agentId: agentFor(modelId),
      ...(state.desktop?.composer?.[agentFor(modelId)]?.SteerOnEnter ? { steerOnEnter: true } : {}),
      modelId: modelId,
      title: '新会话',
      phase: 'analysis',
      status: 'idle',
      turnId: null,
      pending: null,
      messages: [],
      reports: [],
      outcomes: [],
      changes: [],
      verification: blank(),
    }
  }
  // Arrival at a user decision frees the serial analysis slot. A render never calls pump.
  function ensurePool(agent: Agent) {
    const models = modelsFor(state, agent)
    const owner = agent === 'codex' ? state : state.openCode!
    return (owner.pool ??= { enabled: [...models], limit: models.length })
  }
  function bind(s: Session, model: string) {
    s.automatic = true
    s.modelId = model
    ensurePool(s.agentId).last = model
  }
  function allocate(target: Session | RelayTask) {
    const now = Date.now()
    const schedule = (target.schedule ??= { requestedAt: now })
    const { model, checks } = inspectPool(state, now, agentFor(target.modelId))
    if (model) schedule.assigned = { at: now, checks }
    else schedule.waiting = checks
    return model
  }
  function pump() {
    const waiting = state.sessions
      .filter((s) => s.assignment && !s.assignment.paused)
      .sort((a, b) => a.assignment!.order - b.assignment!.order)
    for (const s of waiting) {
      const model = allocate(s)
      if (!model) continue
      const text = s.assignment!.text
      bind(s, model)
      delete s.assignment
      begin(s, text)
    }
    if (!state.relay || state.relay.paused) return
    const tasks = relayTasks(state)
    for (const batch of state.relay.batches) {
      if (!batch.items.some((t) => !t.sessionId)) continue
      const overview = batchOverview(state, batch)
      let active = overview.active
      for (const task of batch.items) {
        if (!task.projectId || task.sessionId) continue
        if (active && overview.slowing && isAutomatic(task.modelId) && !task.release) continue
        const automatic = isAutomatic(task.modelId)
        if (!automatic && tasks.some((t) => t.sessionId && find(t.sessionId)?.status === 'running'))
          continue
        const model = automatic ? allocate(task) : task.modelId
        if (!model) continue
        const project = state.projects.find((p) => p.id === task.projectId)
        if (!project || state.codex.status !== 'connected' || !allModels(state).includes(model)) {
          state.relay.paused = true
          return
        }
        const s = makeSession(task.projectId, model)
        if (automatic) {
          bind(s, model)
          s.workspace = {
            ...project,
            branch: 'argus/' + s.id,
            path: 'C:\\ArgusMock\\worktrees\\' + s.id,
          }
        }
        begin(s, task.source)
        task.modelId = model
        task.sessionId = s.id
        delete task.release
        active = true
        task.analysisTurnId = s.turnId!
        state.sessions.unshift(s)
      }
    }
  }
  function indexHistory(previous?: Snapshot['desktop']) {
    for (const project of state.projects) {
      for (const model of [state.codex.models[0], secondModel]) {
        if (!model || (model === secondModel && !state.openCode)) continue
        const scope =
          state.desktop?.history[agentFor(model)] ?? (state.openCode?.indexHistory ? 'all' : 'off')
        if (
          scope === 'off' ||
          (scope === 'existing' && (!previous || previous.history[agentFor(model)] === 'existing'))
        )
          continue
        const sourceKey = agentFor(model) + '/' + project.id + '/login-history'
        if (state.sessions.some((s) => s.sourceKey === sourceKey)) continue
        const s = makeSession(project.id, model)
        s.sourceKey = sourceKey
        s.history = true
        s.status = 'completed'
        s.title = '修复登录过期问题'
        s.turnId = next('turn')
        append(s, 'user', '登录过期后如何恢复原来的页面？')
        append(
          s,
          'agent',
          s.agentId === 'codex'
            ? '建议保存登录之前的页面位置，在身份确认后回到原页面。'
            : '建议在身份过期时保留当前输入，重新登录后再恢复页面。',
        )
        state.sessions.push(s)
      }
    }
  }
  type Effect = Result<Omit<Receipt, 'commandId' | 'seq'>>
  function apply(c: Command): Effect {
    if (c.type === 'projectVisibility') {
      const project = state.projects.find((p) => p.id === c.projectId)
      if (!project) return stale()
      if (c.hidden) project.hidden = true
      else delete project.hidden
      changed()
      return ok({ projectId: project.id })
    }
    if (c.type === 'projectName') {
      if (!c.name.trim()) return fail('INVALID_INPUT', '请填写项目名称。')
      if (c.projectId) {
        const project = state.projects.find((p) => p.id === c.projectId)
        if (!project) return stale()
        project.name = c.name.trim()
        if (c.icon) project.icon = c.icon
        for (const s of state.sessions)
          if (s.workspace && s.projectId === project.id) s.workspace.name = project.name
        changed()
        return ok({ projectId: project.id })
      }
      const custom = c.path?.trim().replaceAll('/', '\\')
      const used = (path: string) =>
        [...state.projects, ...projects].some((p) => validPath(p.path) === validPath(path))
      if (custom && (!/^[a-z]:\\[^\\]/i.test(custom) || used(custom)))
        return fail(
          'INVALID_INPUT',
          '请输入未使用的 Windows 目录，例如 D:\\Projects\\slate-desktop。',
        )
      const id = next('project')
      let path = custom || 'C:\\ArgusMock\\projects\\' + id
      while (used(path)) path += '-new'
      state.projects.unshift({
        id,
        name: c.name.trim(),
        path,
        ...(c.icon && { icon: c.icon }),
        branch: 'main',
        baseRevision: id + '-1',
      })
      indexHistory()
      changed()
      return ok({ projectId: id })
    }
    if (c.type === 'createBot') {
      if (
        !c.name.trim() ||
        (c.host === 'opencode' && !state.openCode) ||
        profiles(state).some((p) => p.name === c.name.trim())
      )
        return fail('INVALID_INPUT', '请检查名称与宿主。')
      const list = profiles(state)
      const id = next('bot')
      const bot = {
        ...baseProfile(),
        id,
        name: c.name.trim(),
        host: c.host,
        instructions: structuredClone(c.instructions),
      }
      state.bots = { active: id, profiles: [...list, bot] }
      changed()
      return ok({})
    }
    if (c.type === 'chooseBot' || c.type === 'saveExamples') {
      const list = structuredClone(profiles(state))
      const bot = list.find((p) => p.id === c.id)
      if (!bot) return stale()
      if (c.type === 'saveExamples') bot.examples = structuredClone(c.examples)
      state.bots = { active: c.id, profiles: list }
      changed()
      return ok({})
    }
    if (c.type === 'desktopSettings') {
      const previous = state.desktop ?? {
        ...c.value,
        history: { codex: 'off' as const, opencode: 'off' as const },
      }
      state.desktop = structuredClone(c.value)
      if (state.openCode) state.openCode.indexHistory = c.value.history.opencode !== 'off'
      indexHistory(previous)
      changed()
      return ok({})
    }
    if (c.type === 'openWith') {
      state.openWith = { ...c.apps }
      changed()
      return ok({})
    }
    if (c.type === 'quickCommit') {
      const s = find(c.sessionId)
      if (
        !s ||
        s.archived ||
        s.history ||
        s.assignment ||
        s.turnId !== c.previousTurnId ||
        s.pending ||
        s.status === 'running' ||
        s.queue?.length
      )
        return stale()
      if (!c.saveOnly && s.planPausedUntil)
        return fail('BUSY', '套餐额度已用尽，请等待恢复或切换 Agent。')
      const branch = projectOf(s).branch
      const key = actionKey(s, branch)
      const plan = c.plan ?? (c.saveOnly ? undefined : state.submissions?.[key])
      if (!plan) return fail('INVALID_INPUT', '请先设置提交方式。')
      const error = planError(plan, branch)
      if (error) return fail('INVALID_INPUT', error)
      state.submissions = { ...state.submissions, [key]: { ...plan } }
      if (c.saveOnly) {
        changed()
        return ok({ sessionId: s.id, turnId: c.previousTurnId })
      }
      append(s, 'user', submission(plan, branch)).submission = { ...plan }
      append(s, 'agent', commitReceipt(plan))
      changed(s)
      return ok({ sessionId: s.id, turnId: c.previousTurnId })
    }
    if (c.type === 'manageSpace') {
      const project = state.projects.find((p) => p.id === c.projectId)
      const sessions = state.sessions.filter(
        (s) => s.projectId === c.projectId && !s.history && c.ids.includes(s.id),
      )
      const restore = c.action === 'restore'
      if (
        !project ||
        !sessions.length ||
        sessions.length !== c.ids.length ||
        sessions.some((s) => !!s.archived !== restore || archiveReason(s))
      )
        return fail('BUSY', '任务状态已变化，请重新核对。')
      // Check all targets against the same snapshot before dropping any workspace references.
      const reclaim = new Set<Session>()
      if (c.action === 'cleanup') {
        const targets = new Map(c.targets?.map((target) => [target.sessionId, target]))
        for (const session of sessions) {
          const target = targets.get(session.id)
          const workspace = session.workspace
          if (
            target &&
            workspace &&
            workspace.path === target.path &&
            workspace.branch === target.branch &&
            workspace.baseRevision === target.baseRevision &&
            !cleanupReason(session, state)
          ) {
            reclaim.add(session)
          }
        }
      }
      for (const s of sessions) {
        s.archived = !restore
        if (restore) delete s.archivedBranch
        else s.archivedBranch = projectOf(s).branch
        if (restore && s.reclaimed) {
          s.workspace = {
            ...project,
            branch: 'argus/' + s.id + '-restored',
            path: 'C:\\ArgusMock\\worktrees\\' + s.id + '\\restored',
          }
          delete s.reclaimed
          append(s, 'system', '已恢复会话，分配新的模拟工作区。已清理的文件未恢复。')
        } else if (reclaim.has(s)) {
          delete s.workspace
          s.reclaimed = true
        }
      }
      changed()
      return ok({ affected: sessions.length, reclaimed: reclaim.size })
    }
    if (c.type === 'handoff' && find(c.sessionId)?.archived) return stale()
    if (c.type === 'connectOpenCode') {
      state.openCode = {
        ...state.openCode,
        indexHistory: !!state.openCode?.indexHistory || c.indexHistory,
      }
      indexHistory()
      changed()
      return ok({})
    }
    if (c.type === 'sessionTitle' || c.type === 'listSession') {
      const s = find(c.sessionId)
      if (!s || s.history || s.archived || !independent(state, s.id)) return stale()
      if (c.type === 'sessionTitle') {
        const title = c.title.trim()
        if (!title || title.length > 80)
          return fail('INVALID_INPUT', '请填写 1 至 80 个字符的会话名称。')
        s.title = title
      } else {
        if (!state.projects.some((p) => p.id === c.listProjectId)) return stale()
        if (s.projectId === c.listProjectId) delete s.listProjectId
        else s.listProjectId = c.listProjectId
      }
      changed()
      return ok({ sessionId: s.id })
    }
    if (c.type === 'organize') {
      const selected = c.ids.map((id) => find(id))
      if (!selected.length || selected.some((s) => !s || s.projectId !== selected[0]?.projectId))
        return stale()
      if (
        c.action === 'history' &&
        selected.some(
          (s) => !s?.sourceKey || s.pending || s.status === 'running' || s.queue?.length,
        )
      )
        return fail('BUSY', '请先结束当前任务。')
      for (const s of selected) {
        if (!s) continue
        if (c.action === 'moveIn' || c.action === 'history') {
          s.history = c.action === 'history'
          if (s.history) delete s.listProjectId
          s.pinned = false
        } else s.pinned = c.action === 'pin'
      }
      changed()
      return ok({})
    }
    if (c.type === 'handoff') {
      const origin = find(c.sessionId)
      if (
        !origin ||
        origin.history ||
        origin.turnId !== c.previousTurnId ||
        origin.agentId === c.agentId ||
        !state.openCode ||
        !state.codex.models[0]
      )
        return stale()
      const model = modelsFor(state, c.agentId)[0]
      if (!model || !origin.turnId) return stale()
      if ('target' in c || (c.body !== undefined && !c.body.trim())) return stale()
      const s = makeSession(origin.projectId, model)
      if (origin.workspace) {
        const project = state.projects.find((p) => p.id === origin.projectId)
        if (!project) return stale()
        s.workspace = isolatedWorkspace(project, s.id)
      }
      const info: TransferInfo = {
        ...(c.body ? { prompt: c.body.trim() } : handoffContext(origin)),
        ...(c.summaryOnly ? { summaryOnly: true } : {}),
        from: origin.id,
        agentId: origin.agentId,
        branch: projectOf(origin).branch,
        destination: projectOf(s).branch,
        path: projectOf(s).path,
        priorReports: s.reports.length,
        ...(c.note?.trim() ? { note: c.note.trim() } : {}),
      }
      s.handoff = {
        from: origin.id,
        ...(info.choice ? { choice: info.choice } : {}),
        ...(info.reportId ? { reportId: info.reportId } : {}),
      }
      const receipt = begin(s, handoffText(info), info)
      receipt.originView = captureOrigin(origin, projectOf(origin), info.reportId)
      s.title = origin.title
      changed(s)
      return ok({ sessionId: s.id, projectId: s.projectId, turnId: s.turnId! })
    }
    if (c.type === 'poolSave') {
      function checked(agent: Agent, data: PoolSettings) {
        const enabled = modelsFor(state, agent).filter((id) => data.enabled.includes(id))
        if (!Number.isSafeInteger(data.limit) || data.limit < 1 || data.limit > enabled.length)
          return
        return { ...poolFor(state, agent), enabled, limit: data.limit }
      }
      const codex = checked('codex', c)
      const openCode = c.openCode && checked('opencode', c.openCode)
      if (!codex || (c.openCode && !openCode))
        return fail('INVALID_INPUT', '请检查轮询池及并发数量。')
      state.pool = codex
      if (openCode && state.openCode) state.openCode.pool = openCode
      pump()
      changed()
      return ok({})
    }
    if (c.type === 'startAuto') {
      const project = state.projects.find((p) => p.id === c.projectId)
      if (!project || !c.text.trim() || state.codex.status !== 'connected')
        return fail('INVALID_INPUT', '请先连接 Codex 并选择项目。')
      const agent = c.agentId ?? 'codex'
      if (!modelsFor(state, agent).length) return fail('NOT_CONNECTED', '请先确认 Agent 与模型。')
      const s = makeSession(c.projectId, automaticModel(agent))
      // Capture the base on confirmation, even if the pool has no free slot yet.
      if (c.isolated === true) s.workspace = isolatedWorkspace(project, s.id)
      s.title = c.text.trim().slice(0, 48)
      s.schedule = { requestedAt: Date.now() }
      s.assignment = { text: c.text, paused: false, order: db.serial }
      changed(s)
      return ok({
        projectId: s.projectId,
        sessionId: s.id,
        ...(s.turnId ? { turnId: s.turnId } : {}),
      })
    }
    if (c.type === 'resumeAuto') {
      const s = find(c.sessionId)
      if (!s?.assignment?.paused) return stale()
      s.assignment.paused = false
      changed(s)
      return ok({ sessionId: s.id })
    }
    if (c.type === 'relayPace' || c.type === 'relayRelease') {
      const relay = state.relay
      if (!relay || currentBot(state).id !== c.botId) return stale()
      if (c.type === 'relayPace') {
        const disabled = new Set(relay.unpacedBots)
        if (c.enabled) disabled.delete(c.botId)
        else disabled.add(c.botId)
        relay.unpacedBots = [...disabled]
      } else {
        const batch = relay.batches.find(
          (b) => b.id === c.batchId && (b.botId ?? 'default') === c.botId,
        )
        const entry = batch && batchOverview(state, batch).rows[c.index]
        if (!entry?.held) return stale()
        entry.task.release = true
      }
      pump()
      changed()
      return ok({})
    }
    if (c.type === 'relayResume') {
      if (!state.relay?.paused) return stale()
      state.relay.paused = false
      pump()
      changed()
      return ok({})
    }
    if (c.type === 'relayProject') {
      const batch = state.relay?.batches.find(
        (b) => b.id === c.batchId && (b.botId ?? 'default') === c.botId,
      )
      const task = batch?.items[c.index]
      if (
        currentBot(state).id !== c.botId ||
        !task ||
        task.projectId !== '' ||
        task.sessionId ||
        task.reportId
      )
        return stale()
      if (!state.projects.some((p) => p.id === c.projectId))
        return fail('PROJECT_UNAVAILABLE', '请选择已打开的项目。')
      task.projectId = c.projectId
      if (isAutomatic(task.modelId)) task.schedule = { requestedAt: Date.now() }
      pump()
      changed()
      return ok({})
    }
    if (c.type === 'relaySubmit') {
      const botId = c.botId ?? 'default'
      if (currentBot(state).id !== botId) return stale()
      if (
        state.codex.status !== 'connected' ||
        (isAutomatic(c.modelId)
          ? !modelsFor(state, agentFor(c.modelId)).length
          : !allModels(state).includes(c.modelId))
      )
        return fail('NOT_CONNECTED', '请先确认模拟 Agent 与模型。')
      if (!c.text.trim()) return fail('INVALID_INPUT', '请输入任务或查询进度。')
      const items: RelayTask[] = []
      const known = new Set(
        relayTasks(state)
          .map((t) => t.reportId)
          .filter(Boolean),
      )
      const partial = c.deferUnassigned && c.items.some((row) => row.projectId)
      for (const row of c.items) {
        const deferred =
          partial && row.projectId === '' && !row.reportId && !markdownPath(row.source)
        if (
          !row.source.trim() ||
          (!deferred && !state.projects.some((p) => p.id === row.projectId))
        )
          return fail('PROJECT_UNAVAILABLE', '请逐项选择项目。')
        const source = sourceFor(state, row.source)
        if (source?.report.id !== row.reportId || (source && source.project.id !== row.projectId))
          return stale()
        if (source) {
          if (known.has(source.report.id))
            return fail('INVALID_INPUT', '此报告已经关联，请查看原任务。')
          known.add(source.report.id)
          items.push({
            source: row.source,
            projectId: row.projectId,
            reportId: source.report.id,
            sessionId: source.session.id,
            modelId: source.session.modelId,
          })
        } else
          items.push({
            source: row.source,
            projectId: row.projectId,
            modelId: c.modelId,
            ...(isAutomatic(c.modelId) && !deferred
              ? { schedule: { requestedAt: Date.now() } }
              : {}),
          })
      }
      const relay = (state.relay ??= { batches: [], paused: false })
      const n = items.filter((t) => t.sessionId).length
      const reply = items.length
        ? [
            n ? '已关联 ' + n + ' 个原会话' : '',
            items.length > n ? '已接收 ' + (items.length - n) + ' 个独立分析任务' : '',
          ]
            .filter(Boolean)
            .join('，') + '。修改前请逐项确认。'
        : progress(state, botId)
      relay.batches.push({ botId, id: next('batch'), text: c.text, reply, items })
      if (items.length) pump()
      changed()
      return ok({})
    }
    if (c.type === 'connect') {
      if (!['available', 'connected'].includes(state.codex.status))
        return fail('NOT_CONNECTED', '请先安装并登录 Codex，再重新检测。')
      state.codex.status = 'connected'
      changed()
      return ok({})
    }
    if (c.type === 'openProject') {
      const entry = [...state.projects, ...projects].find(
        (p) => validPath(p.path) === validPath(c.path),
      )
      if (!entry) return fail('PROJECT_UNAVAILABLE', '模拟目录不可用，请重新选择。')
      const project = state.projects.find((p) => p.id === entry.id) ?? structuredClone(entry)
      delete project.hidden
      state.projects = [project, ...state.projects.filter((p) => p.id !== entry.id)]
      indexHistory()
      changed()
      return ok({ projectId: entry.id })
    }
    if (c.type === 'createSession') {
      const project = state.projects.find((p) => p.id === c.projectId)
      if (!project) return fail('PROJECT_UNAVAILABLE', '请选择已打开的项目。')
      if (state.codex.status !== 'connected') return fail('NOT_CONNECTED', '请先连接 Codex。')
      if (!allModels(state).includes(c.modelId))
        return fail('MODEL_UNAVAILABLE', '请选择已启用的模型。')
      const s = makeSession(c.projectId, c.modelId)
      if (c.isolated) s.workspace = isolatedWorkspace(project, s.id)
      changed(s)
      return ok({ projectId: s.projectId, sessionId: s.id })
    }
    const s = find(c.sessionId)
    if (!s) return fail('NOT_FOUND', '找不到会话。')
    if (c.type === 'copyReportPath') {
      const report = s.reports.find((r) => r.id === c.reportId)
      if (!report) return fail('NOT_FOUND', '找不到本会话的报告。')
      if (!pathAvailable) return fail('PATH_UNAVAILABLE', '模拟路径不可用。')
      return ok({ sessionId: s.id, path: report.path })
    }
    const source = c.type === 'send' ? c.fromHistory : undefined
    if (
      source &&
      (!s.history ||
        !s.sourceKey ||
        source.threadId !== s.threadId ||
        source.projectId !== s.projectId ||
        source.agentId !== s.agentId)
    )
      return stale()
    if (s.archived || (s.history && !source)) return fail('BUSY', '请先恢复会话或移入项目。')
    if (
      s.planPausedUntil &&
      (c.type === 'send' || c.type === 'generateReport' || c.type === 'resumeQueue')
    )
      return fail('BUSY', '套餐额度已用尽，请等待恢复或切换 Agent。')
    if (c.type === 'editQueued' || c.type === 'moveQueued') {
      const items = s.queue ?? []
      const index = items.findIndex((it) => it.id === c.itemId)
      const item = items[index]
      if (!item) return stale()
      if (c.type === 'editQueued') {
        if (!c.text.trim()) return stale()
        item.text = c.text
      } else {
        const to = items.findIndex((it) => it.id === c.destination)
        if (to < 0) return stale()
        items.splice(index, 1)
        items.splice(to, 0, item)
      }
    } else if (c.type === 'removeQueued') {
      if (!s.queue?.some((item) => item.id === c.itemId)) return stale()
      removeQueued(s, c.itemId)
    } else if (c.type === 'stop' || c.type === 'endAuto') {
      if (
        c.type === 'endAuto' &&
        (!s.automatic ||
          !s.schedule?.assigned ||
          s.phase !== 'analysis' ||
          s.preparingReport ||
          s.status !== 'running' ||
          s.pending)
      )
        return fail('STALE_TURN', '本次分析已结束，请查看会话状态。')
      if (!s.turnId || s.turnId !== c.turnId || !['running', 'waiting'].includes(s.status))
        return fail('STALE_TURN', '该轮已结束。')
      s.pending = null
      interruptReport(s)
      keepOutcome(s, 'stopped')
      if (s.queue?.length) s.queuePaused = true
      s.status = 'stopped'
      append(
        s,
        'system',
        c.type === 'endAuto'
          ? '本次分析已结束，模型占用已释放。'
          : '已停止。已接收的内容和已有变更保留。',
      )
    } else {
      if (state.codex.status !== 'connected') return fail('NOT_CONNECTED', '连接 Codex 后再试。')
      if (!allModels(state).includes(s.modelId))
        return fail('MODEL_UNAVAILABLE', '原模型不可用，不会自动换模。')
      if (c.type === 'generateReport') {
        const retryReport = s.reportInterrupted && ['failed', 'stopped'].includes(s.status)
        const answer = currentChoice(s)
        if (
          !answer ||
          c.previousTurnId !== s.turnId ||
          s.phase !== 'analysis' ||
          (!retryReport && !['idle', 'completed'].includes(s.status)) ||
          s.pending ||
          s.queue?.length
        )
          return stale()
        s.turnId = next('turn')
        s.status = 'running'
        delete s.reportInterrupted
        s.preparingReport = true
        db.clocks[s.id] = { sent: 0, base: projectOf(s).baseRevision, answer }
        append(s, 'system', '正在整理本轮分析与修复建议。')
      } else if (c.type === 'send') {
        if (!c.text.trim()) return fail('INVALID_INPUT', '请输入问题。')
        if (c.previousTurnId !== s.turnId) return fail('STALE_TURN', '会话已有更新，请重新核对。')
        if (['running', 'waiting'].includes(s.status)) return fail('BUSY', '请先处理当前轮次。')
        begin(s, c.text)
        if (source) {
          s.history = false
          s.pinned = false
        }
      } else if (c.type === 'resumeQueue') {
        if (
          s.turnId !== c.turnId ||
          !s.queuePaused ||
          !s.queue?.length ||
          s.status === 'running' ||
          s.status === 'waiting'
        )
          return stale()
        delete s.queuePaused
        startNext(s)
      } else if (c.type === 'enqueue' || c.type === 'steer') {
        if (
          c.turnId !== s.turnId ||
          s.preparingReport ||
          s.phase !== 'analysis' ||
          s.status !== 'running'
        )
          return fail('STALE_TURN', '本轮状态已更新，补充内容未发送。')
        const text =
          'itemId' in c ? s.queue?.find((item) => item.id === c.itemId)?.text : c.text.trim()
        if (!text) return fail('INVALID_INPUT', '没有可用的补充内容。')
        if (c.type === 'enqueue') {
          s.queue ??= []
          s.queue.push({ id: next('queued'), text })
        } else {
          if ('itemId' in c) removeQueued(s, c.itemId)
          const last = s.messages.at(-1)
          if (last?.role === 'agent' && !last.text) s.messages.pop()
          s.messages.push({ id: next('message'), role: 'user', text, guidance: true })
          append(s, 'agent', guidance(text))
        }
      } else {
        const p = s.pending
        if (!p || s.status !== 'waiting' || !matches(p, c)) return stale()
        if (c.type === 'answer' && p.kind === 'question') {
          const selected = p.options.find((o) => o.id === c.optionId)
          if (!selected) return fail('INVALID_INPUT', '请确认一个有效选项。')
          db.clocks[s.id]!.answer = selected.id
          if (c.replyOnly) {
            s.messages.push({
              id: next('message'),
              role: 'user',
              text: selected.label,
              answer: {
                sessionId: p.sessionId,
                turnId: p.turnId,
                requestId: p.requestId,
                revision: p.revision,
                prompt: p.prompt,
                optionId: selected.id,
              },
            })
            const clock = db.clocks[s.id]!
            clock.sent = 0
            clock.reply = summary(selected.id)
            append(s, 'agent', '')
          } else append(s, 'user', selected.label)
          s.status = 'running'
        } else if (
          (c.type === 'decideProposal' || c.type === 'revisePlan') &&
          p.kind === 'proposal'
        ) {
          const report = reportFor(s, p)
          if (
            !report ||
            (c.files && JSON.stringify(c.files) !== JSON.stringify(report.files)) ||
            c.reportId !== p.reportId ||
            c.reportVersion !== p.reportVersion ||
            c.baseRevision !== p.baseRevision
          )
            return stale()
          if (c.type === 'revisePlan') {
            const note = c.note.trim()
            if (!note) return fail('INVALID_INPUT', '请填写需要调整的要求。')
            if (
              projectOf(s).baseRevision !== p.baseRevision ||
              db.clocks[s.id]?.base !== p.baseRevision
            )
              return stale()
            s.messages.push({
              id: next('message'),
              role: 'user',
              text: note,
              decision: { request: structuredClone(p), value: 'revise' },
            })
            propose(s, note)
            return ok({ sessionId: s.id, turnId: s.turnId! })
          }
          if (c.decision === 'reject') {
            s.status = 'idle'
            append(s, 'system', '已拒绝方案，报告保留。')
          } else if (c.decision === 'approve') {
            if (projectOf(s).baseRevision !== p.baseRevision) {
              abort(s, '工作区基线已变化，旧方案失效。')
              return fail('BASE_CHANGED', '请重新分析并确认新版。')
            }
            if (
              state.sessions.some(
                (o) =>
                  !s.workspace &&
                  !o.workspace &&
                  o.projectId === s.projectId &&
                  o.phase === 'repair' &&
                  ['running', 'waiting'].includes(o.status),
              )
            )
              return fail('BUSY', '本项目已有修复在进行。')
            s.status = 'running'
            s.phase = 'repair'
            s.turnId = next('turn')
            append(s, 'system', '已批准报告 v' + p.reportVersion + '，在原线程模拟修复。')
          } else return fail('INVALID_INPUT', '无效的方案决定。')
          s.messages.at(-1)!.decision = { request: structuredClone(p), value: c.decision }
        } else if (c.type === 'decideCommand' && p.kind === 'command') {
          if (
            (c.command !== undefined && c.command !== p.command) ||
            (c.cwd !== undefined && c.cwd !== p.cwd)
          )
            return stale()
          if (c.decision === 'deny') {
            s.verification = {
              status: 'notRun',
              output: '用户拒绝，本次测试未运行。',
              command: p.command,
            }
            append(s, 'system', s.verification.output)
          } else if (c.decision === 'allowOnce') {
            const status = options.verification ?? 'passed'
            s.verification = {
              status,
              command: p.command,
              output: status === 'passed' ? '2 项测试通过（模拟）。' : '取消登录用例失败（模拟）。',
            }
            append(s, 'tool', p.command + ' · ' + s.verification.output)
          } else return fail('INVALID_INPUT', '无效的授权。')
          s.messages.at(-1)!.decision = { request: structuredClone(p), value: c.decision }
          keepOutcome(s, 'completed')
          s.status = 'completed'
          // A session-scoped provider notice for the standalone H01 example.
          if (
            s.agentId === 'codex' &&
            s.verification.status === 'passed' &&
            s.outcomes.length === 1 &&
            !s.handoff &&
            s.messages[0]?.text === quotaSample &&
            !relayTasks(state).some((t) => t.sessionId === s.id)
          ) {
            s.planPausedUntil = Date.now() + 5 * 60_000
          }
        } else return stale()
        s.pending = null
      }
    }
    changed(s)
    return ok({ sessionId: s.id, turnId: s.turnId! })
  }

  const port: ArgusPort = {
    async snapshot() {
      return online ? ok(structuredClone(state)) : offline()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    async dispatch(command) {
      if (!online) return offline()
      if (!command.commandId.trim()) return fail('INVALID_INPUT', '缺少命令标识。')
      // Sort the top-level keys. File lists remain ordered string arrays.
      const fingerprint = fingerprintOf(command)
      const previous = receipts.get(command.commandId)
      if (previous)
        return previous.fingerprint === fingerprint
          ? ok(structuredClone(previous.receipt))
          : fail('ID_CONFLICT', '命令标识已用于其他参数。')
      const result = apply(command)
      if (!result.ok) return result
      const receipt = { commandId: command.commandId, seq: state.seq, ...result.value }
      receipts.set(command.commandId, { fingerprint, receipt })
      return ok(structuredClone(receipt))
    },
  }
  return {
    port,
    receiptFor(command: Command) {
      const entry = receipts.get(command.commandId)
      if (!entry) return null
      if (entry.fingerprint !== fingerprintOf(command)) throw new Error('操作参数不匹配')
      return structuredClone(entry.receipt)
    },
    tick,
    dump: () => JSON.stringify({ ...db, commands: [...receipts] }),
    // Provider feedback is a Mock driver event, never a user command.
    deferModel(model: string, until: number) {
      if (!allModels(state).includes(model) || !Number.isFinite(until) || until <= Date.now())
        return
      const pool = ensurePool(agentFor(model))
      const retryAt = (pool.retryAt ??= {})
      retryAt[model] = Math.max(retryAt[model] ?? 0, until)
      pump()
      changed()
    },
    expireLimits() {
      const now = Date.now()
      let expired = false
      for (const pool of [state.pool, state.openCode?.pool]) {
        const retryAt = pool?.retryAt
        if (!retryAt) continue
        for (const [model, until] of Object.entries(retryAt)) {
          if (until > now) continue
          delete retryAt[model]
          expired = true
        }
      }
      let resumed = false
      for (const session of state.sessions) {
        if (session.planPausedUntil && session.planPausedUntil <= now) {
          delete session.planPausedUntil
          resumed = true
        }
      }
      if (expired) pump()
      if (expired || resumed) changed()
    },
    setOnline(value: boolean) {
      online = value
    },
    setAgent(status: Snapshot['codex']['status'], models = state.codex.models) {
      state.codex = { status, models: [...models] }
      changed()
    },
    setPathAvailable(value: boolean) {
      pathAvailable = value
    },
    changeBase(projectId: string) {
      const p = state.projects.find((x) => x.id === projectId)
      if (p) {
        p.baseRevision = next('external')
        changed()
      }
    },
    reviseProposal(id: string) {
      const s = find(id)
      if (s?.pending?.kind === 'proposal') propose(s)
    },
    reviseCommand(id: string, cwd: string) {
      const s = find(id)
      if (s?.pending?.kind === 'command') {
        s.pending = { ...s.pending, cwd, revision: s.pending.revision + 1 }
        changed(s)
      }
    },
    failRun(id: string, message = '模拟执行器中断。') {
      const s = find(id)
      if (s?.status === 'running') abort(s, message)
    },
  }
}
