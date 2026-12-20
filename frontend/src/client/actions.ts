import type { CommitPlan, Session } from '../contracts/argus.js'
export const actionKey = (s: Session, branch: string) =>
  JSON.stringify([s.projectId, branch, s.agentId])
export function submission(plan: CommitPlan, branch: string) {
  return [
    '仅提交本次会话相关的修改，由你根据差异拟定提交信息。',
    '当前分支 ' + branch + '，目标分支 ' + plan.branch + '。',
    plan.sync ? '请先获取最新目标分支，在工作区安全时 rebase，遇到冲突停止并说明。' : '',
    '完成检查后使用 ' + plan.method + '。归属不清的修改默认跳过，在回执说明。',
  ].join('')
}
export const defaults = { web: '系统默认', md: '系统默认' }
