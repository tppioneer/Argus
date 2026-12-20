/**
 * Fixture repository for the Windows history flow.
 * p and a identify the project and agent, id identifies a thread even when
 * multiple agents return the same title. Only a successful send changes rank.
 */
export const agents = ['Codex', 'Claude Code', 'Gemini CLI']
export const projects = ['Orbit Web', 'Nova API', 'Atlas Docs', 'Pixel Kit']
export const paths = projects.map((a) => 'D:\\Projects\\' + a.toLowerCase().replace(' ', '-'))
export type Thread = {
  id: number
  p: number
  a: number
  title: string
  date: string
  branch: string
  line: string
  hist: boolean
  rank: number
  pin: boolean
  msg: string
  replies?: string[]
  managed?: boolean
}
type Seed = [
  project: number,
  agent: number,
  title: string,
  date: string,
  branch: string,
  line: string,
  historical?: boolean,
]
const data: Seed[] = [
  [
    0,
    0,
    '接入 GitHub 登录',
    '14:32',
    'feat/github-login',
    '登录回调已接通，邮箱相同时需要先验证身份。',
  ],
  [0, 1, '优化首页加载性能', '13:06', 'perf/home', '首屏脚本已拆分，体积减少了 32%。'],
  [0, 2, '重构侧边栏组件', '10:18', 'ui/sidebar', '已补齐收起、展开和键盘导航三种交互。'],
  [
    0,
    0,
    '修复 Token 过期问题',
    '昨天 17:42',
    'fix/token',
    '已定位到并发请求重复刷新令牌的问题。',
    true,
  ],
  [0, 1, '修复 Token 过期问题', '昨天 16:10', 'main', '已整理复现步骤，并给出两种续期方案。', true],
  [0, 0, '完善购物车单元测试', '昨天 11:51', 'test/cart', '新增 8 个边界用例，全部通过。'],
  [
    0,
    2,
    '统一深色模式配色',
    '昨天 09:37',
    'ui/dark',
    '已列出 6 处对比度不足的文本和对应色值。',
    true,
  ],
  [
    0,
    1,
    '订单页筛选条件持久化',
    '周二 16:32',
    'feat/orders',
    '返回列表时恢复上一次的筛选条件和页码。',
  ],
  [
    0,
    0,
    '排查登录态丢失',
    '周二 15:26',
    'fix/session',
    '已复现跨标签页退出后状态未同步的情况。',
    true,
  ],
  [0, 2, '移动端导航适配', '周二 14:20', 'ui/mobile', '已调整窄屏下的导航栏与点击区域。', true],
  [0, 1, '梳理路由权限校验', '周二 09:22', 'main', '权限校验逻辑集中在两个路由守卫中。', true],
  [
    0,
    0,
    '修复提交按钮重复触发',
    '周一 18:40',
    'fix/submit',
    '请求完成前锁定按钮，异常时恢复。',
    true,
  ],
  [0, 1, '完善订单空状态', '周一 14:58', 'feat/orders', '补充无订单和筛选无结果两种提示。', true],
  [0, 2, '排查表格列宽变化', '周一 13:07', 'ui/table', '切换分页时保留用户调整过的列宽。', true],
  [0, 0, '更新依赖版本', '周一 10:20', 'chore/deps', '本地构建已通过。', true],
  [0, 2, '修复图片占位符闪烁', '上周五', 'fix/image', '统一使用缩略图的原始宽高比。', true],
  [0, 1, '支付回调问题复盘', '上周四', 'main', '复盘文档已整理完成。', true],
  [1, 0, '设计用户鉴权接口', '13:50', 'feat/auth', '已整理请求字段与返回码。'],
  [1, 1, '数据库迁移脚本', '昨天 16:40', 'ops/schema', '索引恢复步骤已加入迁移脚本。'],
  [1, 2, '补充超时重试测试', '上周五', 'test/api', '已补充重试次数上限的验证。', true],
  [2, 2, '更新快速入门文档', '昨天 15:44', 'main', '示例命令已调整为 Windows 版本。'],
  [3, 0, '规范组件尺寸', '周一 10:11', 'main', '统一按钮高度和圆角。'],
]
export const initial: Thread[] = data.map(
  ([p, a, title, date, branch, line, hist = false], id) => ({
    p,
    a,
    title,
    date,
    branch,
    line,
    id,
    hist,
    rank: id,
    pin: false,
    msg: '',
  }),
)

export const storageKey = 'argus-win-history-v1'
const agentSettingsKey = 'argus.direct.selection.focus-example.v2'

function validThread(value: unknown): value is Thread {
  if (!value || typeof value !== 'object') return false
  const t = value as Partial<Thread>
  return (
    typeof t.id === 'number' &&
    Number.isSafeInteger(t.id) &&
    t.id >= 0 &&
    typeof t.p === 'number' &&
    Number.isInteger(t.p) &&
    t.p >= 0 &&
    t.p < projects.length &&
    typeof t.a === 'number' &&
    Number.isInteger(t.a) &&
    t.a >= 0 &&
    t.a < agents.length &&
    typeof t.title === 'string' &&
    typeof t.line === 'string' &&
    typeof t.date === 'string' &&
    typeof t.branch === 'string' &&
    typeof t.hist === 'boolean' &&
    typeof t.pin === 'boolean' &&
    Number.isFinite(t.rank) &&
    typeof t.msg === 'string' &&
    (t.managed === undefined || typeof t.managed === 'boolean') &&
    (t.replies === undefined ||
      (Array.isArray(t.replies) && t.replies.every((r) => typeof r === 'string')))
  )
}

export function decodeRecords(raw: string | null): Thread[] {
  if (!raw) return initial
  try {
    const items: unknown = JSON.parse(raw)
    if (!Array.isArray(items) || !items.every(validThread)) return initial
    const ids = new Set(items.map((i) => i.id))
    if (ids.size === items.length && initial.every((t) => ids.has(t.id))) return items
  } catch {
    // An interrupted write should not take down the prototype.
  }
  return initial
}

export function storedThreads(): Thread[] {
  try {
    return decodeRecords(localStorage.getItem(storageKey))
  } catch {
    return initial
  }
}
export function importingDisabled(): boolean {
  try {
    return JSON.parse(localStorage.getItem(agentSettingsKey) || 'null')?.historyScope === 'off'
  } catch {
    return false
  }
}
export function isCodexImport(t: Thread): boolean {
  return t.a === 0 && t.hist && !!initial[t.id]?.hist && !t.managed && !t.msg
}
export function persist(items: Thread[]): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(items))
  } catch {
    /* The in-memory session stays usable with WebView storage disabled. */
  }
}

// Stable gallery links reproduce the six signed-off 07A–F states. Links from
// other modules restore local changes and honor the Codex import preference.
export function launch(hash: string) {
  const route = hash.replace(/^#/, '')
  const moved = ['moved', 'filter', 'menu'].includes(route)
  const selecting = route === 'history'
  const sample = moved || selecting || route === 'preview'
  const items = sample ? initial : storedThreads()
  const hideImports = !sample && importingDisabled()
  const linked = route.match(/^thread-(\d+)$/)
  const row = linked
    ? items.find((r) => r.id === Number(linked[1]) && !(hideImports && isCodexImport(r)))
    : undefined
  const projectRoute = route.match(/^p([0-3])(-history)?$/)
  const p = row?.p ?? Number(projectRoute?.[1] ?? 0)
  const h = selecting || route === 'preview' || !!row?.hist || !!projectRoute?.[2]
  const data = moved ? moveThreads(items, [3, 4], false) : items
  return {
    data,
    p,
    h,
    hideImports,
    menu: route === 'menu' ? 4 : route === 'filter' ? -2 : -1,
    agent: route === 'menu' ? 1 : -1,
    detail: route === 'preview' ? 3 : route === 'new-session' ? -2 : (row?.id ?? -1),
    checked: selecting ? [3, 4] : [],
    moved: route === 'moved',
  }
}

export function byRecency(reverse = false) {
  return (a: Thread, b: Thread) =>
    Number(b.pin) - Number(a.pin) || (a.rank - b.rank) * (reverse ? -1 : 1)
}

export function matchingThreads(pool: Thread[], agent: number, query: string, reverse = false) {
  const term = query.trim().toLowerCase()
  return pool
    .filter(
      (t) =>
        (agent < 0 || agent === t.a) &&
        [t.title, t.branch, agents[t.a]].join(' ').toLowerCase().includes(term),
    )
    .sort(byRecency(reverse))
}

export function moveThreads(items: Thread[], ids: readonly number[], toHistory: boolean) {
  const selected = new Set(ids)
  return items.map((t) =>
    selected.has(t.id) ? { ...t, hist: toHistory, pin: false, managed: true } : t,
  )
}

export function replies(t?: Thread) {
  return t?.replies ?? (t?.msg ? [t.msg] : [])
}

// The mock immediately acknowledges the message. An adapter must call this
// only after the real provider has accepted the send, never on preview.
export function acknowledgeSend(
  items: Thread[],
  active: Thread | undefined,
  project: number,
  agent: number,
  draft: string,
): Thread | null {
  const msg = draft.trim()
  if (!msg) return null
  const seed = active ?? {
    id: items.reduce((id, t) => Math.max(id, t.id + 1), 0),
    a: agent,
    p: project,
    title: msg.slice(0, 28),
    pin: false,
    branch: 'main',
  }
  return {
    ...seed,
    date: '刚刚',
    rank: items.reduce((n, t) => Math.min(n, t.rank), 0) - 1,
    msg,
    replies: [...replies(active), msg],
    line: '已收到消息，当前为本地演示。',
    hist: false,
  }
}
