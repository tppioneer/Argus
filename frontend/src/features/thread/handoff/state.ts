import type { Session, Project, Message } from '../store'
import {
  defaultSessions,
  defaultProjects,
  sessionAgent,
  task as loginTask,
  variants,
} from '../store'
import { combine, type Scope } from '../../guardrails/policy'
import { source } from '../../guardrails/catalog'
import { threadScope } from '../guardedThread'
import type { Candidate } from './routes'

export const origin = 'auth-codex'
export const branch = 'feature/auth'
export const task = '接入 GitHub 登录，保留 Google 登录，补齐授权回调测试。'
export const progress = 'GitHub 登录已接入，原有的 Google 登录流程保持不变。'
export const next = '验证授权成功、取消授权和回调超时三种情况。'
// Only the login thread's confirmed business choice is transferable. The
// answer to an approval, a draft and a previous publish request never qualify.
type LoginReview = { task: string; rule: string; progress: string; next: string }
function loginReview(rule: string): LoginReview {
  return {
    task: loginTask,
    rule,
    progress: 'GitHub 登录已接入，类型检查通过',
    next:
      [
        '验证同邮箱账号仅在邮箱验证通过后关联。',
        '验证同邮箱登录会创建独立账号，原账号数据保持独立。',
        '验证用户须先用原方式登录，才能绑定 GitHub。',
      ][variants.indexOf(rule)] ?? '按已确认的同邮箱规则验证登录流程。',
  }
}

export type Handoff = {
  agent: string
  branch: string
  root: string
  exhausted?: string[]
  stage: 'active' | 'quota' | 'idle' | 'sent' | 'continued'
  from?: { id: string; name: string }
  to?: { id: string; name: string }
  note?: string
  review?: LoginReview
}
const workspace = { branch, root: defaultProjects[0].path, exhausted: ['codex'] }
const base = { pid: 'web', botId: 'codex', mode: '默认权限', historyScope: source(0) }
export const demoProjects = defaultProjects.map((p) => (p.id === 'web' ? { ...p, branch } : p))
export const demoSessions: Session[] = [
  {
    ...base,
    id: origin,
    title: '接入 GitHub 登录',
    modelId: 'gpt',
    time: '刚刚',
    handoff: { ...workspace, agent: 'codex', stage: 'quota' },
    messages: [
      { role: 'u', text: task },
      { role: 'a', bot: 'Codex', time: '14:28', text: progress, step: 'changes' },
    ],
  },
  {
    ...base,
    id: 'auth-tests',
    title: '登录回调测试',
    modelId: 'deep-main',
    time: '25 分钟',
    handoff: { ...workspace, agent: 'deepseek', stage: 'idle' },
    messages: [
      { role: 'u', text: '帮我梳理一下登录回调的测试场景。' },
      {
        role: 'a',
        bot: 'DeepSeek Harness',
        time: '14:03',
        text: '测试可以沿用现有的 OAuth 模拟服务。除了正常登录，还要覆盖用户取消授权和回调超时。',
      },
    ],
  },
  {
    ...base,
    id: 'auth-check',
    title: '梳理鉴权流程',
    modelId: 'glm',
    time: '昨天',
    handoff: { ...workspace, agent: 'zcode', stage: 'idle' },
    messages: [
      { role: 'u', text: '登录状态在哪里处理？' },
      {
        role: 'a',
        bot: 'ZCode',
        time: '昨天',
        text: '登录服务统一处理身份校验和回调。页面只需要发起登录，再展示回调结果。',
      },
    ],
  },
  ...defaultSessions.filter((s) => s.id !== 's0'),
]

// Same workspace and changes as H01, with an available Codex plan for H02.
export const publishSessions: Session[] = demoSessions.map((s) =>
  s.handoff
    ? {
        ...s,
        handoff: {
          ...s.handoff,
          exhausted: [],
          stage: s.id === origin ? 'active' : s.handoff.stage,
        },
      }
    : s,
)

// The regular review thread and the standalone scenarios share the same GitHub
// login example. Bind the review session only for actions, leaving the ordinary
// composer, model selector and saved chat records intact until an actual transfer.
export function actionSource(s: Session, project: Project): Session | undefined {
  if (s.handoff) return s
  if (s.id !== 's0' || !s.answer || s.discarded || s.committed) return
  return {
    ...s,
    handoff: {
      agent: sessionAgent(s),
      review: loginReview(s.answer),
      root: defaultProjects[0].path,
      branch: project.branch || 'main',
      stage: 'active',
    },
  }
}

export function compatibleSession(s: Session, dest: Session, project: Project) {
  const h = s.handoff,
    target = dest.handoff
  return (
    !!h &&
    !!target &&
    target.stage === 'idle' &&
    h.agent !== target.agent &&
    s.pid === dest.pid &&
    !dest.archived &&
    !dest.draft &&
    !dest.messages.some((m) => m.files?.length) &&
    dest.mode === s.mode &&
    h.root === target.root &&
    h.branch === target.branch &&
    project.id === s.pid &&
    project.path === h.root &&
    project.branch === h.branch
  )
}

// An existing destination can have unrelated history before its handoff card.
// Keep the preview and the actual transfer limited to the same request.
export function transferRequest(s: Session) {
  for (let i = s.messages.length - 1; i >= 0; i--) {
    const m = s.messages[i]
    if (m.step === 'received' || (m.role === 'u' && !m.publish && m.text)) return m.text
  }
  return s.handoff?.review?.task ?? task
}

export function transferScope(s: Session, project: Project, target?: Session): Scope {
  const current = threadScope({ ...s, draft: undefined }, project)
  return target ? combine(current, threadScope(target, project)) : current
}
export function transfer(
  s: Session,
  project: Project,
  route: Candidate,
  id: string,
  from: string,
  name: string,
  dest?: Session,
  note = '',
): { original: Session; resumed: Session } | undefined {
  const h = s.handoff
  if (
    !h ||
    !['active', 'quota', 'continued'].includes(h.stage) ||
    route.reason ||
    !route.model.enabled ||
    s.pid !== project.id ||
    h.branch !== project.branch ||
    h.root !== project.path ||
    id === s.id ||
    h.agent === route.id ||
    s.archived ||
    s.discarded
  )
    return
  if (
    dest &&
    (!compatibleSession(s, dest, project) ||
      dest.handoff?.agent !== route.id ||
      id !== dest.id ||
      dest.modelId !== route.model.id)
  )
    return
  const original: Session = { ...s, handoff: { ...h, stage: 'sent', to: { id, name } } }
  const data: Message = {
    role: 'a',
    bot: name,
    time: '14:29',
    step: 'received',
    text: transferRequest(s),
  }
  const resumed: Session = {
    id,
    pid: s.pid,
    title: dest?.title || '继续接入 GitHub 登录',
    botId: dest?.botId ?? s.botId,
    agentId: route.id,
    sourceAgentId: route.id,
    modelId: route.model.id,
    mode: dest?.mode ?? (s.mode === '只读模式' ? s.mode : '默认权限'),
    time: '刚刚',
    pinned: dest?.pinned,
    historyScope: transferScope(s, project, dest),
    handoff: {
      root: h.root,
      exhausted: h.exhausted,
      branch: h.branch,
      agent: route.id,
      stage: 'continued',
      from: { id: s.id, name: from },
      note: note.trim() || undefined,
      review: h.review,
    },
    messages: [...(dest?.messages ?? []), data],
    committed: s.committed,
    commitMessage: s.commitMessage,
  }
  return { original, resumed }
}
