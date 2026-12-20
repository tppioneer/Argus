import { useState } from 'react'
import { FileCheck2, ShieldCheck, LockKeyhole, GitBranch, Folder } from 'lucide-react'
import { reportFor, type Proposal, type Permission } from '../client/review.js'
import type { Navigation } from './useNavigation.js'
import './decision.css'

function section(markdown: string, heading: string) {
  return markdown
    .split('## ' + heading + '\n')[1]
    ?.split('\n## ')[0]
    ?.trim()
}

export function ProposalCard({
  request,
  nav,
  inbox,
}: {
  request: Proposal
  nav: Navigation
  inbox: boolean
}) {
  const session = nav.state.sessions.find((s) => s.id === request.sessionId)
  const project = session?.workspace ?? nav.state.projects.find((p) => p.id === session?.projectId)
  const report = session && reportFor(session, request)
  const [files] = useState(() => report?.files.slice())
  if (!project || !report || !session)
    return <p role="status">来源信息已变化，请返回原会话核对。</p>
  const changed =
    project.baseRevision !== report.baseRevision ||
    JSON.stringify(files) !== JSON.stringify(report.files)
  const locked = nav.disabled || !nav.connected || !nav.online
  return (
    <section className="question review">
      <div className="review-caption">
        <FileCheck2 size={16} />
        方案审批 · v{report.version}
      </div>
      <strong>允许在 {project.name} 的原会话中修复吗？</strong>
      <div className="review-meta">
        {session.title} · {project.branch} · 基线 {report.baseRevision}
      </div>
      <dl>
        <dt>问题原因</dt>
        <dd>{section(report.markdown, '根因')}</dd>
        <dt>修改方案</dt>
        <dd>{section(report.markdown, '方案')}</dd>
        <dt>验证方法</dt>
        <dd>{section(report.markdown, '验证')}</dd>
        <dt>写入范围</dt>
        <dd>
          {report.files.map((path) => (
            <code key={path}>{path}</code>
          ))}
        </dd>
      </dl>
      {changed && <p role="status">当前基线或文件范围已变化，请拒绝旧方案后重新分析。</p>}
      <footer>
        {inbox && (
          <button disabled={nav.busy} onClick={nav.close}>
            稍后处理
          </button>
        )}
        <button
          className="reject"
          disabled={locked}
          onClick={() => nav.decideProposal(request, 'reject')}
        >
          拒绝方案
        </button>
        <button
          className="confirm"
          disabled={locked || changed}
          onClick={() => nav.decideProposal(request, 'approve')}
        >
          <ShieldCheck size={15} />
          批准在原会话修复
        </button>
      </footer>
    </section>
  )
}

export function PermissionCard({
  request,
  nav,
  inbox,
}: {
  request: Permission
  nav: Navigation
  inbox: boolean
}) {
  const source = nav.state.sessions.find((s) => s.id === request.sessionId)
  const project = source?.workspace ?? nav.state.projects.find((p) => p.id === source?.projectId)
  const [deferred, defer] = useState(false)
  const locked = nav.disabled || !nav.connected || !nav.online || !source || !project
  if (deferred)
    return (
      <button className="retry" onClick={() => defer(false)}>
        <LockKeyhole size={14} />
        查看待授权命令
      </button>
    )
  return (
    <section className="question review permission">
      <div className="review-caption">
        <LockKeyhole size={15} />
        命令授权 · 模拟
      </div>
      <strong>允许在 {project?.name} 运行这条命令吗？</strong>
      <div className="review-meta">
        {source?.title} · {source?.modelId}
      </div>
      <div className="command-body">
        <div>
          <Folder size={15} />
          <span title={request.cwd}>{request.cwd}</span>
          <GitBranch size={14} />
          {project?.branch}
        </div>
        <pre>
          <span>PS&gt; </span>
          <code>{request.command}</code>
        </pre>
      </div>
      <b>执行原因</b>
      <p>
        {request.purpose}。{request.impact}
      </p>
      <footer>
        <button disabled={nav.busy} onClick={() => (inbox ? nav.close() : defer(true))}>
          稍后处理
        </button>
        <button
          className="reject"
          disabled={locked}
          onClick={() => nav.decidePermission(request, 'deny')}
        >
          拒绝
        </button>
        <button
          className="confirm"
          disabled={locked}
          onClick={() => nav.decidePermission(request, 'allowOnce')}
        >
          <ShieldCheck size={15} />
          仅允许本次
        </button>
      </footer>
    </section>
  )
}
