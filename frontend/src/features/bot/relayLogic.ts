import type {
  Action,
  Batch,
  Choice,
  DispatchInput,
  DispatchResult,
  DispatchState,
  Session,
} from './dispatch'
import { analyses, markdownFor } from './analysisFixtures'
import { parseInput, parseMarkdown } from './localIntake'
import { defaultPrefs } from './botPreferences'
import { projects } from './hostPlan'
import { schedule } from './workerPool'
import { scopeForProject, managed } from '../guardrails/catalog'
import { combine, type Policy, type Scope } from '../guardrails/policy'
import {
  assignedRoute,
  chooseModel,
  mayContinue,
  taskScope,
  enterprise,
  hostModel,
} from './guardedRoutes'
export const localPrefs = {
  ...defaultPrefs,
  tools: Object.fromEntries(
    Object.keys(defaultPrefs.tools).map((key) => [key, { lead: false, worker: false }]),
  ),
  leadPrompt:
    '只分发任务、收集各会话回传的方案和执行结果。\n本地报告优先沿用原会话。问题标题分别交给独立会话只读分析。\n集中呈现待决定的问题。逐项确认后再通知原会话修改，不主动查询线上问题单。',
  workerPrompt:
    '在 {{project}} 中分析「{{title}}」，说明根因、修改方案和验证方法。\n先只读分析，列出目标文件。等待用户确认当前版本后在本会话修改。\n方案有变化时重新确认。完成后回传文件和验证结果。',
  cards: [
    {
      id: 'local',
      icon: 'doc',
      title: '本地文档',
      text: '收集已有会话的分析报告',
      visible: true,
    },
    {
      id: 'titles',
      icon: 'dts',
      title: '按标题分析',
      text: '先分别分析，等我确认再改',
      visible: true,
    },
    {
      id: 'results',
      icon: 'query',
      title: '收集结果',
      text: '看看哪些方案还需要我确认',
      visible: true,
    },
  ],
}
export const names = {
  blocked: '已限制',
  queued: '排队中',
  ready: '已分析',
  project: '待选项目',
  analysis: '分析中',
  review: '待确认',
  fix: '修改中',
  done: '已回传',
}
export const projectName = (id: string | null | undefined) =>
  projects.find((p) => p.id === id)?.name
export const titleExample =
  '按标题分析以下问题，先给方案\n1. ' + analyses[3].title + '\n2. ' + analyses[4].title
export const reportExample = analyses.flatMap((r) => (r.path ? [r.path] : []))
export function seed(policy?: Policy): DispatchState {
  const existing: Session[] = analyses.flatMap((r) =>
    r.path && r.sessionId && r.model && r.worker
      ? [
          {
            ...r,
            ...(policy && { scope: scopeForProject(r.projectId) }),
            phase: 'ready',
            kind: 'report',
            submitted: false,
            body: markdownFor(r),
            history: [],
            revision: 0,
          },
        ]
      : [],
  )
  return { sessions: existing, batches: [], serial: 1050, ...(policy && { policy }) }
}
export function byPath(path: string, sessions: Session[]) {
  // Only a complete, exact path from a session's own report can resume it.
  if (!/^[a-z]:[\\/]/i.test(path)) return
  const matches = sessions.filter((s) => s.kind !== 'external' && s.path === path)
  return matches.length === 1 ? matches[0] : undefined
}
export const byId = (id: string | null | undefined, sessions: Session[]) =>
  sessions.find((s) => s.sessionId === id)
export const rowsOf = (batch: Batch | null | undefined, sessions: Session[]) =>
  batch?.ids.map((id) => byId(id, sessions)).filter((s) => s !== undefined) || []
export const todo = (s: Pick<Session, 'phase'>) =>
  s.phase === 'review' || s.phase === 'project' || s.phase === 'blocked'
export const tag = (s: Pick<Session, 'kind'>) =>
  s.kind === 'report' ? '原会话' : s.kind === 'external' ? '本地文档' : '按标题分析'
export const sourceLabel = (s: Pick<Session, 'kind'>) =>
  s.kind === 'external' ? '新会话' : s.kind === 'report' ? '原会话' : '独立会话'
export const cleanTitle = (s: string) =>
  s
    .trim()
    .replace(/^[-•*]\s+|^\d+[.、)]\s*/, '')
    .replace(/[。；]+$/, '')
    .trim()
export function readInput(text: string) {
  const data = parseInput(text)
  const q = cleanTitle(text)
  if (!data.paths.length && !data.titles.length && q && !/[\r\n]/.test(q)) {
    const exact = analyses.find((s) => s.title === q)
    if (
      exact ||
      (!/进度|汇总|修改方案|确认|结果|状态|报告|分析文档|^追加|^DTS\s*\d|[?？]|https?:/i.test(q) &&
        /失败|异常|丢失|失效|错误|超时|无法|卡顿|空白|中断|崩溃|缺失|重复|报错|闪退|不生效|遮挡/.test(
          q,
        ))
    ) {
      data.titles = [q]
      data.note = ''
    }
  }
  return data
}
const inferProject = (title: string) =>
  /前端|页面|网页|表格|Web/i.test(title)
    ? 'orbit'
    : /后端|接口|服务端|API/i.test(title)
      ? 'nova'
      : /手册|Docs/i.test(title)
        ? 'atlas'
        : null
function makeSession(
  items: Session[],
  serial: number,
  choice: Choice,
  {
    title,
    path,
    body,
    standalone,
    draftScope,
  }: { title: string; path?: string; body?: string; standalone?: boolean; draftScope?: Scope },
  policy?: Policy,
): Session {
  const sample = body ? null : analyses.find((r) => r.title === title)
  const parsed = body ? parseMarkdown(body) : null
  // A selected local file never establishes a destination via its filename or contents.
  const projectId = choice.projectId || (body ? null : sample?.projectId || inferProject(title))
  // Keep sample thread identities consistent with review and archive views.
  const canonical: Record<string, number> = {
    订单列表翻页后筛选条件丢失: 1050,
    批量上传在第十个文件处中断: 1051,
    '导出 CSV 时列顺序错误': 1052,
    小屏幕下表头遮挡第一行: 1053,
    鉴权令牌刷新异常: 1054,
  }
  let id = canonical[title] || Math.max(serial, 1055)
  while (items.some((s) => s.sessionId === 'S-' + id)) id = Math.max(1055, id + 1)
  const sessionId = 'S-' + id
  const prepared = !!parsed?.plan
  // Inferring a project from a keyword or a Markdown title can suggest a
  // destination, but cannot establish the origin of the supplied content.
  const scope =
    policy &&
    combine(
      scopeForProject(projectId),
      scopeForProject(body ? null : (sample?.projectId ?? choice.projectId)),
      ...(draftScope ? [draftScope] : []),
    )
  const model = scope && policy ? chooseModel(choice.worker, scope, policy, items) : ''
  return {
    ...(sample || {}),
    ...parsed,
    id: sessionId,
    sessionId,
    projectId,
    title: parsed?.title || title,
    path: path || null,
    body: body || '',
    worker: choice.worker,
    ...(!policy && choice.models && { models: choice.models }),
    model,
    ...(scope && { scope }),
    history: [],
    revision: 0,
    submitted: !standalone,
    kind: body ? 'external' : 'title',
    phase: !projectId ? 'project' : policy && !model ? 'blocked' : prepared ? 'review' : 'analysis',
    simulated: !sample,
  }
}
export function independent(
  state: DispatchState,
  title: string,
  choice: Choice,
  draftScope?: Scope,
): DispatchState {
  const row = makeSession(
    state.sessions,
    state.serial,
    choice,
    {
      title,
      standalone: true,
      draftScope,
    },
    state.policy,
  )
  return {
    ...state,
    sessions: schedule(state.sessions, [...state.sessions, row]),
    serial: state.serial + 1,
  }
}
export function route(
  state: DispatchState,
  {
    paths = [],
    uploads = [],
    titles = [],
    note = '',
    choice,
    botId,
    appendTo,
    host: requested,
    draftScope,
  }: DispatchInput,
): DispatchResult {
  let sessions = state.sessions.slice(),
    serial = state.serial
  const old = state.batches.find((b) => b.id === appendTo && b.botId === botId)
  const host = state.policy
    ? (old?.host ?? requested ?? { worker: enterprise, model: hostModel(enterprise) ?? '' })
    : undefined
  if (host) {
    const route = assignedRoute(host)
    if (!route.available || route.zone !== 'internal')
      return { state, added: [], skipped: ['主控需要内部模型，请选择支持内部模型的 Bot。'] }
  }
  const ids = old ? [...old.ids] : [],
    skipped: string[] = [],
    added: string[] = []
  const include = (r: Session) => {
    if (
      ids.includes(r.sessionId) ||
      ids.some((id) => byId(id, sessions)?.origin?.sessionId === r.sessionId)
    )
      return
    ids.push(r.sessionId)
    added.push(r.sessionId)
    const active: Session = {
      ...r,
      kind: !r.submitted && r.phase === 'ready' ? 'report' : r.kind,
      submitted: true,
      phase: r.phase === 'ready' ? 'review' : r.phase,
    }
    // A submitted historical report keeps its original endpoint. A prohibited
    // endpoint cannot be silently rebound to a different model.
    if (state.policy) {
      active.scope = taskScope(r)
      if (
        active.phase !== 'project' &&
        active.phase !== 'done' &&
        !mayContinue(active, state.policy)
      )
        active.phase = 'blocked'
    }
    if (sessions.includes(r)) sessions[sessions.indexOf(r)] = active
    else sessions.push(active)
  }
  for (const path of new Set(paths)) {
    const existing = byPath(path, sessions)
    if (!existing) {
      skipped.push(
        path +
          (sessions.filter((s) => s.path === path).length > 1
            ? ' 匹配多份文档，请选择具体文件。'
            : ' 未关联本地文档，请选择对应文件。'),
      )
      continue
    }
    if (choice.projectId && existing.projectId && choice.projectId !== existing.projectId) {
      skipped.push(path + ' 属于 ' + projectName(existing.projectId) + '，已跳过。')
      continue
    }
    include(existing)
  }
  for (const file of uploads) {
    if (!file.body?.trim()) {
      skipped.push(file.name + ' 为空，已跳过。')
      continue
    }
    // Imported file contents and names are never trusted as session credentials.
    const existing = sessions.find(
      (s) =>
        ids.includes(s.sessionId) &&
        s.kind === 'external' &&
        s.body === file.body &&
        s.path === file.name &&
        (!choice.projectId || s.projectId === choice.projectId),
    )
    if (existing) {
      include(existing)
      continue
    }
    const row = makeSession(
      sessions,
      serial++,
      choice,
      {
        title: file.name.replace(/\.m(arkdown|d)$/i, ''),
        body: file.body,
        path: file.name,
      },
      state.policy,
    )
    include(row)
  }
  for (const title of new Set(titles.map(cleanTitle).filter(Boolean))) {
    if (ids.some((id) => byId(id, sessions)?.title === title)) continue
    const sample = analyses.find((s) => s.title === title)
    if (choice.projectId && sample && choice.projectId !== sample.projectId) {
      skipped.push('「' + title + '」属于 ' + projectName(sample.projectId) + '，未派发。')
      continue
    }
    include(makeSession(sessions, serial++, choice, { title, draftScope }, state.policy))
  }
  if (!added.length) return { state, skipped, added, batch: old }
  const batch: Batch = old
    ? {
        ...old,
        ids,
        appended: [...(old.appended || []), ...added.map((id) => byId(id, sessions)!.title)],
        skipped: [...old.skipped, ...skipped],
      }
    : {
        botId,
        ...(state.policy && { host }),
        id: 'group-' + (state.batches.length + 1),
        ids,
        skipped,
        choice,
        note,
        initialTitles: titles,
        initialPaths: [...paths, ...uploads.map((f) => f.name)],
      }
  return {
    state: {
      ...state,
      sessions: schedule(state.sessions, sessions),
      serial,
      batches: [batch, ...state.batches.filter((b) => b.id !== batch.id)],
    },
    added,
    skipped,
    batch,
  }
}
export function transition(
  item: Session,
  action: Action,
  policy: Policy | undefined = item?.scope ? managed : undefined,
): Session {
  const s = item
  if (!s) return s
  if (action.type === 'assign' && s.phase === 'project' && projectName(action.projectId)) {
    const assigned: Session = {
      ...s,
      projectId: action.projectId,
      phase: s.body && s.plan ? 'review' : 'analysis',
    }
    if (policy) {
      assigned.scope = taskScope(assigned)
      if (!mayContinue(assigned, policy)) assigned.phase = 'blocked'
    }
    return assigned
  }
  if (policy && !mayContinue(s, policy)) return s
  if (action.type === 'returned' && s.phase === 'analysis') {
    const record: Session = {
      ...s,
      cause: s.cause || '需要结合实际项目复现问题，核对触发条件与相关日志。',
      plan: s.plan || '先增加覆盖「' + s.title + '」的复现用例，再修正触发问题的处理逻辑。',
      check: s.check || '运行复现用例和相邻模块的回归测试。',
      phase: s.submitted ? 'review' : 'ready',
      path:
        s.path ||
        'D:\\Reports\\' +
          (s.projectId === 'orbit' ? 'Orbit' : s.projectId === 'nova' ? 'Nova' : 'Atlas') +
          '\\' +
          s.sessionId +
          '.md',
    }
    if (!s.body || s.kind !== 'external') record.body = markdownFor(record)
    return record
  }
  if (action.type === 'revise' && ['review', 'ready'].includes(s.phase) && action.content?.trim()) {
    const revision = s.revision + 1
    const change = action.content.trim()
    const paths = [
      ...new Set(
        change.match(
          /(?:src|app|lib|tests|docs)\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+\.[a-zA-Z0-9]+/g,
        ) || [],
      ),
    ]
    const files = paths.length ? [...new Set([...(s.files || []), ...paths])] : s.files
    return {
      ...s,
      revision,
      files,
      phase: 'analysis',
      plan: s.plan + '\n' + change,
      history: [...s.history, { type: 'feedback', text: change }],
    }
  }
  if (
    action.type === 'approve' &&
    s.phase === 'review' &&
    s.plan &&
    s.projectId &&
    s.submitted &&
    action.revision === s.revision
  ) {
    return {
      ...s,
      approved: s.revision,
      phase: 'fix',
      history: [...s.history, { type: 'approve', text: '方案已确认，继续在本会话修改并验证。' }],
    }
  }
  if (action.type === 'finish' && s.phase === 'fix' && s.approved === s.revision) {
    return {
      ...s,
      phase: 'done',
      history: [
        ...s.history,
        {
          type: 'result',
          text: s.result || '已模拟回传结果，实际变更与验证需连接本地 Agent。',
        },
      ],
    }
  }
  return s
}
// A restricted report can be reanalysed only in a new, internal session.
// An untouched original remains available under its own identity and path.
function restartInternal(state: DispatchState, id: string): DispatchState {
  const item = byId(id, state.sessions)
  if (!state.policy || !item || item.phase !== 'blocked' || !item.projectId) return state
  const scope = taskScope(item)
  const model = chooseModel(enterprise, scope, state.policy, state.sessions, true)
  if (!model) return state
  let serial = state.serial
  while (byId('S-' + serial, state.sessions)) serial++
  const sessionId = 'S-' + serial
  const next: Session = {
    ...item,
    scope,
    sessionId,
    id: sessionId,
    worker: enterprise,
    model,
    phase: 'analysis',
    origin: { sessionId: item.sessionId, path: item.path },
    kind: item.kind === 'external' ? 'external' : 'title',
    path: null,
    history: [],
    revision: 0,
    approved: undefined,
  }
  const sessions = state.sessions.filter((s) => s !== item)
  if (item.path) sessions.push({ ...item, phase: 'ready', submitted: false })
  sessions.push(next)
  return {
    ...state,
    serial: serial + 1,
    sessions,
    batches: state.batches.map((b) =>
      b.ids.includes(id) ? { ...b, ids: b.ids.map((n) => (n === id ? sessionId : n)) } : b,
    ),
  }
}
export function act(state: DispatchState, ids: string[], action: Action): DispatchState {
  if (action.type === 'internal') return ids.length === 1 ? restartInternal(state, ids[0]) : state
  return {
    ...state,
    sessions: schedule(
      state.sessions,
      state.sessions.map((s) =>
        ids.includes(s.sessionId) ? transition(s, action, state.policy) : s,
      ),
    ),
  }
}
