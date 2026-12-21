import type { Session as Report } from './dispatch'
import type { PreviewDocument, Respond } from './relayTypes'
import {
  GitBranch,
  CheckCircle2,
  CornerDownRight,
  Download as DownloadIcon,
  LockKeyhole,
  X,
} from 'lucide-react'
import { projects } from './hostPlan'
import { nameOf, bodyOf, Project, MD, revision, reviewable } from './RelayFrame'

export function Download({ row }: { row: PreviewDocument }) {
  return (
    <a
      title="下载 Markdown"
      aria-label="下载 Markdown"
      download={nameOf(row.path)}
      href={'data:text/markdown;charset=utf-8,' + encodeURIComponent(bodyOf(row))}
    >
      <DownloadIcon size={16} />
    </a>
  )
}
export function Worktree({ row, compact = false }: { row: Report; compact?: boolean }) {
  if (!row.worktree) return null
  const { branch, path } = row.worktree
  return (
    <span className={'rl-tree' + (compact ? ' rl-tree-mini' : '')} title={path}>
      <GitBranch size={14} />
      <span>独立 Worktree</span>
      <code>{branch}</code>
      <code>{path}</code>
    </span>
  )
}
export function Summary({ row }: { row: Report }) {
  return (
    <div className="rl-findings">
      {row.cause && (
        <div>
          <b>问题原因</b>
          <p>{row.cause}</p>
        </div>
      )}
      <div>
        <b>修改方案</b>
        <p>{row.plan}</p>
      </div>
      {row.check && (
        <div>
          <b>验证方法</b>
          <p>{row.check}</p>
        </div>
      )}
      {(row.phase === 'review' || row.phase === 'ready') && (
        <div className="rl-write-scope">
          <b>写入范围</b>
          {row.files?.length ? (
            <span>
              {row.files.map((path) => (
                <code key={path}>{path}</code>
              ))}
            </span>
          ) : (
            <small>请在会话中补充目标文件路径后再确认。</small>
          )}
        </div>
      )}
    </div>
  )
}
export function Result({ row }: { row: Pick<Report, 'history' | 'tests' | 'files' | 'result'> }) {
  return (
    <div className="rl-result">
      <p>{row.result || row.history.at(-1)?.text}</p>
      {!!row.files?.length && (
        <div>
          {row.files.map((f) => (
            <code key={f}>{f}</code>
          ))}
        </div>
      )}
      {!!row.tests && (
        <span>
          <CheckCircle2 size={14} />
          {row.tests} 项测试通过
        </span>
      )}
    </div>
  )
}
export function InternalRestart({ action }: { action: Respond }) {
  return (
    <div className="rl-guard-block">
      <LockKeyhole size={16} />
      <span>此任务仅可使用内部模型。新会话将重新分析，方案需再次确认。</span>
      <button className="rl-soft rl-guard-resume" onClick={() => action({ type: 'internal' })}>
        新建内部会话
      </button>
    </div>
  )
}
export function ProjectQuestion({
  action,
  boundProjectId,
}: {
  action: Respond
  boundProjectId?: string
}) {
  return (
    <div className="rl-question">
      <p>
        {boundProjectId ? '请确认附件属于当前项目，再继续处理。' : '请选择这项任务的所属项目。'}
      </p>
      <div>
        {projects
          .filter((p) => !boundProjectId || p.id === boundProjectId)
          .map((p) => (
            <button key={p.id} onClick={() => action({ type: 'assign', projectId: p.id })}>
              <Project id={p.id} />
            </button>
          ))}
      </div>
    </div>
  )
}
export function Approve({
  row,
  action,
  disabled = false,
  label = '仅允许此项修改',
}: {
  row: Report
  action: Respond
  disabled?: boolean
  label?: string
}) {
  return (
    <button
      className="primary rl-approve"
      key={row.sessionId + revision(row)}
      disabled={disabled || !reviewable(row)}
      onClick={() => action({ type: 'approve', revision: row.revision })}
    >
      <CornerDownRight size={15} />
      {label}
    </button>
  )
}
export function Attachment({
  path,
  drop,
  file,
}: {
  path: string
  drop: () => void
  file?: boolean
}) {
  return (
    <div className="rl-attachment">
      <MD size={16} />
      <div>
        <span>{path}</span>
      </div>
      <small className="rl-unlinked">{file ? '外部文档 · 新会话' : '未关联 · 请选择文件'}</small>
      <button onClick={drop} aria-label={'移除 ' + path}>
        <X size={14} />
      </button>
    </div>
  )
}
