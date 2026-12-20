import type { Project } from '../store'

export type PublishSettings = { method: 'push' | 'mr'; target: string; rebase: boolean }

// Only short branch names, never a refspec, an option or a shell expression.
function validBranch(value: string): boolean {
  return (
    typeof value === 'string' &&
    /^[\p{L}\p{N}_./-]+$/u.test(value) &&
    !/\p{Default_Ignorable_Code_Point}/u.test(value) &&
    !/^(?:-|refs\/|HEAD$)/i.test(value) &&
    !value.includes('..') &&
    value.split('/').every((part) => part && !/^\.|\.$|\.lock$/i.test(part))
  )
}

export function branchError(
  target: string,
  method: PublishSettings['method'],
  source: string,
): string {
  if (method !== 'push' && method !== 'mr') return '请选择提交方式'
  if (!validBranch(source)) return '请核对当前分支'
  if (!target) return '请填写目标分支'
  if (!validBranch(target)) return '请输入有效的分支短名'
  if (method === 'mr' && target === source) return 'PR 目标不能是当前分支'
  return ''
}

export function publishPrompt(settings: PublishSettings, source: string): string {
  const { method, target, rebase } = settings
  if (branchError(target, method, source) || typeof rebase !== 'boolean') return ''
  const push = method === 'push'
  const steps = [`请确认当前分支为 ${source}，按默认流程预检，只纳入本会话的改动。`]
  if (rebase) {
    steps.push(
      `提交前先用 git fetch 更新 origin/${target}，再将当前分支 rebase 到该分支的最新提交。若无法安全同步或发生冲突，停止并报告。`,
    )
  }
  steps.push(
    '根据实际改动，按仓库规范生成提交说明并提交。',
    push
      ? `用 git push 推送到 origin/${target}，禁止强推。`
      : `按项目规范用企业 git mr 向 ${target} 提 PR，禁止强推。`,
    `请返回提交哈希和${push ? '推送结果' : ' PR 链接'}。有未纳入的改动，在结果中简要说明。`,
  )
  return steps.join('\n')
}

// A prototype response to illustrate an Agent's preflight, not a computed Git result.
export function publishReceipt(
  { method, target, rebase }: PublishSettings,
  hasExcludedChanges: boolean,
) {
  const sync = rebase ? `先同步 origin/${target} 并执行 rebase，再` : ''
  const action = method === 'mr' ? `向 ${target} 发起 PR` : `推送到 origin/${target}`
  const note = hasExcludedChanges ? '\n部分改动未纳入本次提交，仍保留在工作区。' : ''
  return `我会${sync}根据本会话的改动生成提交说明，提交后${action}。${note}`
}

function storageKey(project: Project, source: string) {
  return 'argus.publish.v1.' + JSON.stringify([project.id, project.path, source])
}

// A failed write must override any older persistent value for this page.
const temporary = new Map<string, string>()

export function readPublishSettings(project: Project, source: string): PublishSettings | undefined {
  const key = storageKey(project, source)
  try {
    const raw = temporary.get(key) ?? localStorage.getItem(key)
    if (!raw) return
    const saved = JSON.parse(raw)
    if (
      !saved ||
      typeof saved !== 'object' ||
      Object.keys(saved).some((k) => !['method', 'target', 'rebase'].includes(k))
    )
      return
    // Existing two-field preferences must never opt a workspace into rebasing.
    const { method, target, rebase = false } = saved
    if (typeof rebase === 'boolean' && !branchError(target, method, source))
      return { method, target, rebase }
  } catch {
    // Storage may be blocked, unavailable or contain an invalid JSON record.
    return
  }
}

export function writePublishSettings(
  project: Project,
  source: string,
  { method, target, rebase }: PublishSettings,
): boolean {
  if (branchError(target, method, source) || typeof rebase !== 'boolean') return false
  const key = storageKey(project, source)
  const raw = JSON.stringify({ method, target, rebase })
  try {
    localStorage.setItem(key, raw)
    temporary.delete(key)
    return true
  } catch {
    temporary.set(key, raw)
    return false
  }
}
