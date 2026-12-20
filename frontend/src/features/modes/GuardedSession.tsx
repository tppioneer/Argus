import { ChevronRight, FileText, LockKeyhole, Plus, ShieldCheck, ShieldHalf, X } from 'lucide-react'
import { evaluate, type Route } from '../guardrails/policy'
import { managed, repos, reports, source } from '../guardrails/fixtures'
import type { SessionGuard } from './sessionPool'
import '../guardrails/guardrails.css'
import './guardedSession.css'

export type Report = (typeof reports)[number]
export const zoneLabel: Record<Route['zone'], string> = {
  internal: '内部',
  external: '外部',
  unknown: '未核验',
}

export function ScopeBadge({
  guard,
  project,
  details,
}: {
  guard: SessionGuard
  project: number
  details: () => void
}) {
  const decision = evaluate(guard.scope, guard.policy)
  const open = decision === 'allowed'
  const reason = {
    sensitive: evaluate(source(project), managed) === 'sensitive' ? '敏感仓库' : '含敏感来源',
    unknown: '来源待核验',
    stale: '策略已过期',
    allowed: guard.scope.nonGit && !guard.scope.repoIds.length ? '普通目录' : '白名单仓库',
  }[decision]
  return (
    <>
      <i />
      <div className="gr-root">
        <button
          className={'dr-scope gr-scope' + (open ? ' allowed' : '')}
          onClick={details}
          title="查看安全护栏"
        >
          {open ? <ShieldCheck size={15} /> : <ShieldHalf size={15} />}
          {reason} · {open ? '可用外部模型' : '仅内部模型'} <ChevronRight size={13} />
        </button>
      </div>
    </>
  )
}

export function ReportPicker({
  visible,
  toggle,
  select,
}: {
  visible: boolean
  toggle: () => void
  select: (r: Report) => void
}) {
  return (
    <div className="dr-relative gr-root">
      <button className="dr-plus" aria-label="添加附件" aria-expanded={visible} onClick={toggle}>
        <Plus size={18} />
      </button>
      {visible && (
        <div className="gr-menu gr-project dr-report-menu">
          <div className="gr-caption">从本地会话添加文档</div>
          {reports.map((r) => (
            <button key={r.name} onClick={() => select(r)}>
              <FileText size={15} />
              {r.name}
              <span className="gr-fill" />
              <small>{repos[r.p].name}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function Attachment({ report, remove }: { report: Report; remove: () => void }) {
  return (
    <div className="gr-root">
      <div className="gr-attach">
        <FileText size={16} />
        {report.name}
        <span>{repos[report.p].name}</span>
        <button aria-label="移除附件" onClick={remove}>
          <X size={14} />
        </button>
      </div>
    </div>
  )
}

export function Interception({
  message,
  change,
  manage,
}: {
  message: string
  change?: () => void
  manage?: () => void
}) {
  return (
    <div className="gr-root">
      <div className="gr-block gr-row dr-intercept" role="alert">
        <div className="gr-lockicon">
          <LockKeyhole size={18} />
        </div>
        <div>
          <strong>当前模型不可用</strong>
          <p>{message}</p>
        </div>
        <div className="gr-fill" />
        {change ? (
          <button className="gr-primary" onClick={change}>
            切换到内部模型
          </button>
        ) : (
          manage && (
            <button className="gr-primary" onClick={manage}>
              设置 Agent 与模型
            </button>
          )
        )}
      </div>
    </div>
  )
}
