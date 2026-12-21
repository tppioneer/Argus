// Keep these values independent of the desktop icon bundle and session history.
export type BotRole = 'lead' | 'worker'
export type ExampleCard = {
  id: string
  icon: string
  title: string
  text: string
  visible: boolean
}
export type BotPreferences = {
  lead: string
  worker: string
  leadModel: string
  workerModel: string
  limit: number
  tools: Record<string, Record<BotRole, boolean>>
  leadPrompt: string
  workerPrompt: string
  cards: ExampleCard[]
}
export type BotProfile = { projectId?: string; id: string; name: string; prefs: BotPreferences }

const storageKey = 'argus.bot.preferences.v1'
const agents = ['企业 Agent', 'Codex', 'Claude Code', 'OpenCode', 'ZCode', 'DeepSeek Harness']
const models = [
  'Qwen3-Coder',
  'DeepSeek V3.2',
  'GLM-5',
  'DeepSeek V4 Pro',
  'GPT-5.4',
  'Claude Sonnet 4.6',
  'Gemini 3.1 Pro',
]
const icons = ['dts', 'mr', 'query', 'inbox', 'issue', 'spark', 'doc']
export const promptVariables = {
  lead: ['request', 'tools'],
  worker: ['project', 'id', 'title', 'detail', 'action'],
} as const

export const defaultTaskLimit = 3
export const defaultPrefs: BotPreferences = {
  lead: 'Codex',
  worker: 'OpenCode',
  leadModel: 'GPT-5.4',
  workerModel: '自动轮询',
  limit: defaultTaskLimit,
  tools: {
    dts: { lead: true, worker: false },
    gitlab: { lead: true, worker: true },
    github: { lead: false, worker: false },
    jira: { lead: false, worker: false },
  },
  leadPrompt: [
    '根据请求「{{request}}」，从 {{tools}} 中选择工具。',
    '用 DTS 查问题单，用 GitLab 查 MR。用户只想查询时，返回清单即可。',
    '需要执行时，按所属项目为每项任务创建独立会话。只对归属不明的任务提问。',
    '其他任务继续并行处理。收到子会话的反馈后，按项目汇总结果。',
  ].join('\n'),
  workerPrompt: [
    '在 {{project}} 中处理 {{id}}「{{title}}」。',
    '阅读任务描述「{{detail}}」，然后{{action}}。',
    '只读任务仅回传依据和建议。修复问题后补充回归测试。',
    '向主控说明验证结果和剩余风险。',
  ].join('\n'),
  cards: [
    {
      id: 'dts',
      icon: 'dts',
      title: '处理问题单',
      text: '处理 DTS 80632517、80632608',
      visible: true,
    },
    { id: 'mr', icon: 'mr', title: '检视代码', text: '帮我检视所有待审的 MR', visible: true },
    {
      id: 'query',
      icon: 'query',
      title: '查询优先级',
      text: '看看今天有哪些高优先级问题',
      visible: true,
    },
    {
      id: 'inbox',
      icon: 'inbox',
      title: '我的待办',
      text: '把分给我的 DTS 单都处理一下',
      visible: false,
    },
  ],
}

const token = /{{([^{}]*)}}/g
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
const filled = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0

export function renderPrompt(template: string, vars: Record<string, unknown> = {}) {
  // User and task text are literal data, even when they contain braces or "$&".
  return template.replace(token, (original, raw: string) => {
    const key = raw.trim()
    return Object.hasOwn(vars, key) && vars[key] != null ? String(vars[key]) : original
  })
}

export function prefsError(prefs: unknown): string {
  if (!record(prefs)) return '无法读取 Bot 设置'
  if (!filled(prefs.lead) || !agents.includes(prefs.lead)) return '请选择主控 Agent'
  if (!filled(prefs.leadModel) || !models.includes(prefs.leadModel)) return '请选择主控模型'
  if (!filled(prefs.worker) || !agents.includes(prefs.worker)) return '请选择子 Agent'
  if (
    !filled(prefs.workerModel) ||
    (prefs.workerModel !== '自动轮询' && !models.includes(prefs.workerModel))
  )
    return '请选择子 Agent 模型'
  if (
    typeof prefs.limit !== 'number' ||
    !Number.isInteger(prefs.limit) ||
    prefs.limit < 1 ||
    prefs.limit > 8
  )
    return '并发数应为 1 到 8 之间的整数'
  if (!record(prefs.tools)) return '请检查 MCP 工具权限'
  for (const key of new Set([...Object.keys(defaultPrefs.tools), ...Object.keys(prefs.tools)])) {
    const entry = prefs.tools[key]
    if (!record(entry) || typeof entry.lead !== 'boolean' || typeof entry.worker !== 'boolean')
      return '请检查 MCP 工具权限'
  }
  for (const role of ['lead', 'worker'] as const) {
    const prompt = prefs[role + 'Prompt']
    const name = role === 'lead' ? '主控 Agent' : '子 Agent'
    if (!filled(prompt)) return '请填写' + name + ' 的提示词'
    for (const [raw, key] of prompt.matchAll(token)) {
      if (!promptVariables[role].some((allowed) => allowed === key.trim()))
        return name + ' 无法使用变量 ' + raw
    }
    if (/{{|}}/.test(prompt.replace(token, ''))) return name + ' 的变量格式有误，请使用双花括号'
  }
  if (!Array.isArray(prefs.cards)) return '无法读取首页示例'
  const ids = new Set<string>()
  for (const [index, card] of prefs.cards.entries()) {
    const name = '第 ' + (index + 1) + ' 条首页示例'
    if (!record(card) || !filled(card.id) || ids.has(card.id)) return name + ' 的标识缺失或重复'
    ids.add(card.id)
    if (!filled(card.icon) || !icons.includes(card.icon)) return '请为' + name + '选择图标'
    if (!filled(card.title)) return '请填写' + name + '的标题'
    if (!filled(card.text)) return '请填写' + name + '的输入内容'
    if (typeof card.visible !== 'boolean') return '请设置' + name + '是否显示'
  }
  return ''
}

export function isBotPreferences(value: unknown): value is BotPreferences {
  return prefsError(value) === ''
}
export function isBotProfile(value: unknown): value is BotProfile {
  return record(value) && filled(value.id) && filled(value.name) && isBotPreferences(value.prefs)
}

export function loadPrefs(): BotPreferences {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (isBotPreferences(saved)) return saved
  } catch {
    /* A blocked storage API falls back to the offline fixtures. */
  }
  return structuredClone(defaultPrefs)
}

export function savePrefs(prefs: BotPreferences) {
  if (prefsError(prefs)) return false
  try {
    localStorage.setItem(storageKey, JSON.stringify(prefs))
    return true
  } catch {
    return false
  }
}
