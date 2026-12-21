import type { CommitPlan, Session, Snapshot } from '../contracts/argus.js'
export const actionKey = (s: Session, branch: string) =>
  JSON.stringify([s.projectId, branch, s.agentId])

export function changedFiles(state: Snapshot, session: Session) {
  const paths = new Set<string>()
  for (const item of state.sessions) {
    if (
      item.projectId !== session.projectId ||
      item.reclaimed ||
      item.history ||
      item.workspace?.path !== session.workspace?.path ||
      item.workspace?.branch !== session.workspace?.branch
    )
      continue
    for (const change of item.changes) paths.add(change.path)
    for (const outcome of item.outcomes)
      for (const change of outcome.changes) paths.add(change.path)
  }
  return paths.size
}

export function shortTarget(branch: string) {
  return branch.replace(/^origin\//, '')
}

function validRef(value: string) {
  return (
    /^[\p{L}\p{N}_.\/-]+$/u.test(value) &&
    !/^(?:-|refs\/|HEAD$|origin\/)/i.test(value) &&
    !value.includes('..') &&
    value.split('/').every((part) => part && !/^\.|\.$|\.lock$/i.test(part))
  )
}

export function planError(plan: CommitPlan, source: string) {
  if (!['git push', 'git mr'].includes(plan.method) || typeof plan.sync !== 'boolean')
    return '请检查提交配置。'
  if (!validRef(source)) return '请检查当前分支。'
  const target = shortTarget(plan.branch)
  if (!validRef(target)) return '请输入有效的目标分支短名。'
  if (plan.method === 'git mr' && source === target) return '企业 PR 的目标不能是当前分支。'
  return ''
}

export function destination(plan: CommitPlan) {
  return (plan.method === 'git push' ? 'origin/' : '') + shortTarget(plan.branch)
}

export function submission(plan: CommitPlan, branch: string) {
  if (planError(plan, branch)) return ''
  const target = shortTarget(plan.branch)
  const steps = ['请确认当前分支为 ' + branch + '，按默认流程预检，只纳入本会话的改动。']
  if (plan.sync)
    steps.push(
      '提交前用 git fetch 获取 origin/' +
        target +
        ' 的最新提交，再将当前分支 rebase 到该提交。无法安全同步或发生冲突时停止并说明。',
    )
  steps.push('根据实际改动，按仓库规范生成提交说明并提交。')
  steps.push(
    plan.method === 'git push'
      ? '用 git push 推送到 origin/' + target + '，禁止强推。请返回提交哈希和推送结果。'
      : '按项目规范用企业 git mr 向 ' + target + ' 提 PR，禁止强推。请返回提交哈希和 PR 链接。',
  )
  steps.push('未纳入的改动留在工作区，在回执中简要说明。')
  return steps.join('\n')
}

export function commitReceipt(plan: CommitPlan) {
  return (
    '已收到模拟提交提示词。' +
    (plan.sync ? '计划先同步 origin/' + shortTarget(plan.branch) + ' 并 rebase，再' : '计划') +
    (plan.method === 'git mr'
      ? '向 ' + destination(plan) + ' 发起企业 PR'
      : '推送到 ' + destination(plan)) +
    '。未执行 Git，也未向远端发送数据。'
  )
}
export const defaults = { web: '系统默认', md: '系统默认' }
