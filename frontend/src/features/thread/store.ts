import type { PublishSettings } from './handoff/publish'
import type { Handoff } from './handoff/state'
import type { SourceFile } from './rich/sourceRefs'
import type { ServiceDemo } from './rich/localSamples'
import { useState, useEffect } from 'react'
import {
  summary as performanceSummary,
  request as performanceRequest,
  type Report,
} from './rich/samples'
import type { Scope } from '../guardrails/policy'
export type Project = {
  id: string
  name: string
  icon: number
  path: string
  branch?: string
  closed?: boolean
}
export type Model = { id: string; name: string; provider: string; enabled: boolean }
export type Agent = {
  id: string
  name: string
  description: string
  prompt: string
  modelId: string
  icon: string
}
export type Message = {
  role: 'u' | 'a'
  publish?: PublishSettings
  text: string
  files?: string[]
  time?: string
  bot?: string
  agentId?: string
  report?: Report
  service?: ServiceDemo
  sources?: SourceFile[]
  step?: 'changes' | 'received' | 'reviewed' | 'switched'
}
export type Session = {
  handoff?: Handoff
  id: string
  pid: string
  title: string
  time: string
  archived?: boolean
  pinned?: boolean
  // A persona, the source of a session and the current executor are independent.
  botId: string
  sourceAgentId?: string
  agentId?: string
  decisionAgentId?: string
  modelId: string
  mode: string
  messages: Message[]
  draft?: string
  draftScope?: Scope
  historyScope?: Scope
  selection?: number
  custom?: string
  answer?: string | null
  answeredAt?: string
  viewed?: number[]
  committed?: boolean
  commitMessage?: string
  discarded?: boolean
}
export type Preferences = {
  theme: 'light' | 'dark' | 'auto'
  name: string
  focus?: boolean
}

type State = {
  chats: Session[]
  projects: Project[]
  bots: Agent[]
  models: Model[]
  settings: Preferences
  current: string
  order: 'recent' | 'alpha'
  rightWidth: number | null
  'thread-answers': Record<string, string>
}

export function readPersisted<K extends keyof State>(key: K, initial: State[K]): State[K] {
  try {
    const raw = localStorage.getItem('argus-v2-focus-' + key)
    if (!raw) return initial
    const value: unknown = JSON.parse(raw)
    if (!compatible(key, value, initial)) return initial
    return key === 'chats' ? ((value as Session[]).map(withIdentity) as State[K]) : value
  } catch {
    return initial
  }
}

/** Local demo state only. Keys match the signed-off Windows preview. */
export function usePersistedState<K extends keyof State>(
  key: K,
  initial: State[K],
  isolated = false,
) {
  const [state, set] = useState<State[K]>(() => (isolated ? initial : readPersisted(key, initial)))
  useEffect(() => {
    if (isolated) return
    try {
      localStorage.setItem('argus-v2-focus-' + key, JSON.stringify(state))
    } catch {
      /* WebView storage may be disabled. Keep the state in memory. */
    }
  }, [key, state, isolated])
  return [state, set] as const
}

// Keep optional session fields while rejecting incompatible cached demo data.
function compatible<K extends keyof State>(
  key: K,
  value: unknown,
  fallback: State[K],
): value is State[K] {
  if (fallback === null) return value === null || typeof value === 'number'
  if (Array.isArray(fallback)) {
    if (!Array.isArray(value)) return false
    if (!value.length && key !== 'chats') return false
    if (!fallback.length) return true
    const required = Object.entries(fallback[0]).filter(
      ([key]) =>
        !['archived', 'agentId', 'sourceAgentId'].includes(key) &&
        fallback.every((sample) => key in sample),
    )
    return value.every(
      (entry) =>
        entry &&
        typeof entry === 'object' &&
        required.every(([key, sample]) =>
          Array.isArray(sample) ? Array.isArray(entry[key]) : typeof entry[key] === typeof sample,
        ),
    )
  }
  if (fallback && typeof fallback === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    return Object.entries(fallback).every(
      ([key, sample]) => typeof Reflect.get(value, key) === typeof sample,
    )
  }
  return typeof value === typeof fallback
}
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
export const defaultModels: Model[] = [
  { id: 'gpt', name: 'GPT-5.4', provider: 'OpenAI', enabled: true },
  { id: 'gpt-code', name: 'GPT-5.3-Codex', provider: 'OpenAI', enabled: true },
  { id: 'sonnet', name: 'Claude Sonnet 4.6', provider: 'Anthropic', enabled: true },
  { id: 'pro', name: 'Gemini 3.1 Pro', provider: 'Google', enabled: true },
  { id: 'glm', name: 'GLM-5', provider: 'Z.ai', enabled: true },
  { id: 'deep-main', name: 'DeepSeek V4 Pro', provider: 'DeepSeek', enabled: true },
  { id: 'deep', name: 'DeepSeek V4 Flash', provider: 'DeepSeek', enabled: false },
]
export const defaultBots: Agent[] = [
  {
    id: 'codex',
    name: 'Codex',
    description: '开发功能、修复问题，协助你完成代码修改。',
    prompt: '你是一名经验丰富的软件工程师，注重清晰、可维护的实现。',
    modelId: 'gpt',
    icon: 'code',
  },
  {
    id: 'ui',
    name: '界面设计师',
    description: '从视觉层次、动效和易用性上打磨界面。',
    prompt: '从设计师的视角给出具体可操作的界面改进建议。',
    modelId: 'pro',
    icon: 'pen',
  },
  {
    id: 'review',
    name: '代码审查员',
    description: '检查变更，发现潜在缺陷和测试盲区。',
    prompt: '审查代码，按影响大小列出风险、修改建议和验证方法。',
    modelId: 'sonnet',
    icon: 'search',
  },
]
// Shared by the in-place settings dialog and the chat workbench. Only Bot defaults
// are repaired on commit. Existing sessions must never inherit a replacement route.
export const readThreadModels = () => readPersisted('models', defaultModels)
export const readThreadBots = () => readPersisted('bots', defaultBots)

export function repairBotDefaults(bots: Agent[], models: Model[]) {
  const first = models.find((m) => m.enabled)
  if (!first) return bots
  return bots.map((b) =>
    models.some((m) => m.enabled && m.id === b.modelId) ? b : { ...b, modelId: first.id },
  )
}

export function saveThreadModels(models: Model[]) {
  if (!models.some((m) => m.enabled)) return
  const bots = readThreadBots()
  const repaired = repairBotDefaults(bots, models)
  const key = 'argus-v2-focus-models'
  const previous = localStorage.getItem(key)
  localStorage.setItem(key, JSON.stringify(models))
  try {
    if (repaired.some((b, i) => b !== bots[i])) {
      localStorage.setItem('argus-v2-focus-bots', JSON.stringify(repaired))
    }
  } catch (error) {
    // Keep the catalog and Bot defaults aligned if storage ran out mid-commit.
    if (previous === null) localStorage.removeItem(key)
    else localStorage.setItem(key, previous)
    throw error
  }
}

export const defaultProjects: Project[] = [
  { id: 'web', name: 'Orbit Web', icon: 0, path: 'D:\\Projects\\orbit-web' },
  { id: 'api', name: 'Nova API', icon: 1, path: 'D:\\Projects\\nova-api', closed: true },
  { id: 'docs', name: 'Atlas Docs', icon: 2, path: 'D:\\Projects\\atlas-docs', closed: true },
  { id: 'kit', name: 'Pixel Kit', icon: 3, path: 'D:\\Projects\\pixel-kit', closed: true },
]
// A user can change a project's icon. Its imported history belongs to the stable id.
export function historyProject(pid: string): number {
  return defaultProjects.findIndex((p) => p.id === pid)
}
export const task = '帮我在登录页增加 GitHub 登录，和现有的 Google 登录保持一致。'
export const intro = '我先检查一下现有的登录流程，复用 Google 登录的组件和认证逻辑。'
export const summary = 'GitHub 登录已接入，类型检查通过。还有一个账号关联规则需要你确认。'
// Matches the ownership of the shared project-history rows. Do not infer an
// existing conversation's owner from its mutable model, display name or role.
const seededAgent: Record<string, string> = {
  s1: 'claude',
  s2: 'gemini',
  s4: 'claude',
  s5: 'gemini',
}
const seededModel: Record<string, string> = { claude: 'sonnet', gemini: 'pro' }
const seededName: Record<string, string> = { claude: 'Claude Code', gemini: 'Gemini CLI' }

export function sourceAgent(s: Session) {
  return s.sourceAgentId ?? s.handoff?.agent ?? seededAgent[s.id] ?? s.agentId ?? 'codex'
}

export function sessionAgent(s: Session) {
  return s.handoff?.agent ?? s.agentId ?? sourceAgent(s)
}

// Upgrade the previous fixture's all-Codex default without rewriting a single
// historical reply, an explicit model preference or an existing handoff.
function withIdentity(s: Session): Session {
  if (s.sourceAgentId && s.agentId) return s
  const owner = sourceAgent(s)
  const oldDefault = !s.agentId && !s.handoff && s.modelId === 'gpt' && s.botId === 'codex'
  return {
    ...s,
    sourceAgentId: owner,
    agentId: sessionAgent(s),
    modelId: oldDefault ? (seededModel[owner] ?? s.modelId) : s.modelId,
  }
}

export const defaultSessions: Session[] = [
  ['web', '接入 GitHub 登录', '刚刚', '', ''],
  ['web', '优化首页加载性能', '32 分钟', performanceRequest, performanceSummary],
  [
    'web',
    '重构侧边栏组件',
    '昨天',
    '侧边栏的组件怎么拆分？',
    '把侧边栏分为导航、项目树和个人菜单三个组件。工作区负责当前项目，展开状态由项目树自己管理。',
  ],
  [
    'api',
    '设计用户鉴权接口',
    '2 小时',
    '整理一下登录接口要测试的场景。',
    '覆盖正常登录、凭证失效、网络超时和用户快速重复提交。每种失败都要保留可重试的入口。',
  ],
  [
    'api',
    '数据库迁移脚本',
    '昨天',
    '数据库迁移怎么设计才更安全？',
    '先备份并验证恢复流程，再新增允许空值的字段，分批回填数据。确认旧版本不再读取旧字段后，再单独移除。',
  ],
  [
    'docs',
    '更新快速入门文档',
    '周一',
    '安装文档的开头应该放什么？',
    '先给出环境要求和最短的启动步骤，附上成功运行的预期结果。把可选配置和常见问题放在后面。',
  ],
  [
    'docs',
    '整理 API 示例',
    '周日',
    '接口示例应该怎么组织？',
    '建议每个接口提供一个最小请求、成功响应，以及一个常见错误示例。',
  ],
  [
    'kit',
    '规范组件尺寸',
    '上周',
    '帮我整理主题颜色的命名。',
    '先按用途区分背景、文本、边框和交互色。深色模式只替换这些变量，组件可以直接复用。',
  ],
  [
    'web',
    '响应式布局调整',
    '上周',
    '平板端的卡片要怎么排？',
    '试试用 Grid 设定最小列宽 280px。桌面端排三列，平板端两列，手机端自动变成一列。',
  ],
].map<Session>(([pid, title, time, u, a], i) => {
  const id = 's' + i
  const agentId = seededAgent[id] ?? 'codex'
  return {
    id,
    pid,
    title,
    time,
    archived: i === 8 || i === 6,
    botId: 'codex',
    sourceAgentId: agentId,
    agentId,
    modelId: seededModel[agentId] ?? 'gpt',
    mode: '默认权限',
    messages: u
      ? [
          { role: 'u', text: u },
          {
            role: 'a',
            text: a,
            bot: seededName[agentId] ?? 'Codex',
            agentId,
            ...(i === 1 ? { report: 'overview' as const, time: '13:06' } : {}),
          },
        ]
      : [],
  }
})
export const variants = ['验证邮箱后关联已有账号', '创建独立账号', '提示用户通过原方式登录']
export const stamp = () => '14:34'
/** Fixed responses preserve the prototype's timing and never call an Agent. */
export function answerFor(
  text: string,
  bot: { name: string; icon: string },
  project: { id: string; name: string },
) {
  if (text.includes('取消授权'))
    return '已补测取消授权的场景。取消后返回登录页，原账号保持未关联状态。'
  if (/(你好|hello|hi\b)/i.test(text))
    return (
      '你好，我是 ' +
      bot.name +
      '。当前项目是 ' +
      project.name +
      '。可以试试让我梳理需求，或者分析一段代码。'
    )
  if (/(情况|进度|现状|改了什么|总结|概括)/.test(text) && project.id === 'web')
    return 'Orbit Web 的示例任务是接入 GitHub 登录，涉及登录按钮、OAuth 配置和环境变量三个部分。建议补充同邮箱关联和用户取消授权两种场景的测试。'
  if (/代码|示例|实现/.test(text) && /登录|github|oauth/i.test(text)) {
    return [
      '让两个按钮共用一个登录函数，用 `provider` 区分登录方式。',
      '```tsx',
      'const login = (provider: "google" | "github") => () => signIn(provider)',
      '',
      '<Button onClick={login("github")}>使用 GitHub 登录</Button>',
      '```',
      '原来的 Google 登录按钮也可以复用同一个函数。',
    ].join('\n')
  }
  if (/登录|github|oauth/i.test(text))
    return '建议把第三方登录统一收口到同一个回调里。检查首次登录、身份冲突、取消授权这三种状态，并给出可重试的错误提示。'
  if (/测试|test/i.test(text))
    return '可以按正常路径、边界输入和异常恢复三组编写用例。先用单元测试覆盖输入校验，再用集成测试验证状态变化和失败重试。'
  if (/bug|修复|问题|审查/.test(text) || bot.icon === 'search')
    return (
      '排查「' +
      text.slice(0, 45) +
      '」时，建议先稳定复现，再检查最近改动和异常分支。把复现步骤写成一个失败的测试，就能验证修复是否有效。'
    )
  if (bot.icon === 'pen' || /设计|界面|样式/.test(text))
    return '建议先把最常用的操作放到一个固定区域，用蓝色标记当前选择。次要设置收进菜单，并为加载、空白和失败状态分别设计反馈。'
  return (
    '关于「' +
    text.slice(0, 54) +
    '」，我建议先在 ' +
    project.name +
    ' 中确定最小可验证的改动，复用现有组件，再补上边界测试。当前是本地演示，没有读取或修改真实项目。'
  )
}
