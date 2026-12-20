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
export function seed(): DispatchState {
  const existing: Session[] = analyses.flatMap((r) =>
    r.path && r.sessionId && r.model && r.worker
      ? [
          {
            ...r,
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
  return { sessions: existing, batches: [], serial: 1050 }
}
const modelNames = ['GPT-5.4', 'Claude Sonnet 4.6', 'Gemini 3.1 Pro']
function allocate(sessions: Session[]) {
  const load = (m: string) =>
    sessions.filter((s) => ['analysis', 'fix'].includes(s.phase) && s.model === m).length
  return [...modelNames].sort((a, b) => load(a) - load(b))[0]
}
export function byPath(path: string, sessions: Session[]) {
  const matches = sessions.filter((s) => s.path === path)
  return matches.length === 1 ? matches[0] : undefined
}
export const byId = (id: string | null | undefined, sessions: Session[]) =>
  sessions.find((s) => s.sessionId === id)
export const rowsOf = (batch: Batch | null | undefined, sessions: Session[]) =>
  batch?.ids.map((id) => byId(id, sessions)).filter((s) => s !== undefined) || []
export const todo = (s: Pick<Session, 'phase'>) => s.phase === 'review' || s.phase === 'project'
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
  }: { title: string; path?: string; body?: string; standalone?: boolean },
): Session {
  const sample = body ? null : analyses.find((r) => r.title === title)
  const parsed = body ? parseMarkdown(body) : null
  const projectId = choice.projectId || sample?.projectId || inferProject(title)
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
    model: allocate(items),
    history: [],
    revision: 0,
    submitted: !standalone,
    kind: body ? 'external' : 'title',
    phase: !projectId ? 'project' : prepared ? 'review' : 'analysis',
    simulated: !sample,
  }
}
export function independent(state: DispatchState, title: string, choice: Choice): DispatchState {
  const row = makeSession(state.sessions, state.serial, choice, {
    title,
    standalone: true,
  })
  return {
    ...state,
    sessions: [...state.sessions, row],
    serial: state.serial + 1,
  }
}
export function route(
  state: DispatchState,
  { paths = [], uploads = [], titles = [], note = '', choice, botId, appendTo }: DispatchInput,
): DispatchResult {
  let sessions = state.sessions.slice(),
    serial = state.serial
  const old = state.batches.find((b) => b.id === appendTo && b.botId === botId)
  const ids = old ? [...old.ids] : [],
    skipped: string[] = [],
    added: string[] = []
  const include = (r: Session) => {
    if (ids.includes(r.sessionId)) return
    ids.push(r.sessionId)
    added.push(r.sessionId)
    const active: Session = {
      ...r,
      kind: !r.submitted && r.phase === 'ready' ? 'report' : r.kind,
      submitted: true,
      phase: r.phase === 'ready' ? 'review' : r.phase,
    }
    if (sessions.includes(r)) sessions[sessions.indexOf(r)] = active
    else sessions.push(active)
  }
  for (const path of new Set(paths)) {
    const existing = byPath(path, sessions)
    if (!existing) {
      skipped.push(
        path +
          (sessions.some((s) => s.path === path)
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
        s.kind === 'external' &&
        s.body === file.body &&
        s.path === file.name &&
        (!choice.projectId || s.projectId === choice.projectId),
    )
    if (existing) {
      include(existing)
      continue
    }
    const row = makeSession(sessions, serial++, choice, {
      title: file.name.replace(/\.m(arkdown|d)$/i, ''),
      body: file.body,
      path: file.name,
    })
    include(row)
  }
  for (const title of new Set(titles.map(cleanTitle).filter(Boolean))) {
    if (ids.some((id) => byId(id, sessions)?.title === title)) continue
    const sample = analyses.find((s) => s.title === title)
    if (choice.projectId && sample && choice.projectId !== sample.projectId) {
      skipped.push('「' + title + '」属于 ' + projectName(sample.projectId) + '，未派发。')
      continue
    }
    include(makeSession(sessions, serial++, choice, { title }))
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
      sessions,
      serial,
      batches: [batch, ...state.batches.filter((b) => b.id !== batch.id)],
    },
    added,
    skipped,
    batch,
  }
}
export function transition(item: Session, action: Action): Session {
  const s = item
  if (!s) return s
  if (action.type === 'assign' && s.phase === 'project' && projectName(action.projectId)) {
    return {
      ...s,
      projectId: action.projectId,
      phase: s.body && s.plan ? 'review' : 'analysis',
    }
  }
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
export function act(state: DispatchState, ids: string[], action: Action): DispatchState {
  return {
    ...state,
    sessions: state.sessions.map((s) => (ids.includes(s.sessionId) ? transition(s, action) : s)),
  }
}
